import ClientPackage from '../models/ClientPackage.js';
import Package from '../models/Package.js';
import Session from '../models/Session.js';

/**
 * Fulfil a captured payment inside the caller's MongoDB transaction.
 *
 * This function does not start or commit its own transaction.
 * Both Razorpay Checkout verification and webhook processing
 * must call this function using their existing transaction.
 */
export async function fulfilPaidPayment({
  payment,
  transaction,
  paidAt = new Date()
}) {
  if (!payment || payment.status !== 'paid') {
    throw new Error('Only captured payments can be fulfilled.');
  }

  const metadata = payment.metadata || {};

  // A session payment can only confirm the exact hold created for it.
  if (payment.purpose === 'session') {
    if (!payment.session_id) {
      payment.metadata = {
        ...metadata,
        fulfilmentStatus: 'requires_recovery',
        fulfilmentReason: 'missing_session_reference'
      };

      await payment.save({ session: transaction });

      return {
        status: 'requires_recovery',
        reason: 'missing_session_reference'
      };
    }

    const existingSession = await Session.findOne({
      _id: payment.session_id,
      therapist_id: payment.therapist_id,
      client_id: payment.client_id,
      payment_id: payment._id
    }).session(transaction);

    if (!existingSession) {
      payment.metadata = {
        ...metadata,
        fulfilmentStatus: 'requires_recovery',
        fulfilmentReason: 'session_hold_not_found'
      };

      await payment.save({ session: transaction });

      return {
        status: 'requires_recovery',
        reason: 'session_hold_not_found'
      };
    }

    // Idempotent retry: this payment already confirmed its session.
    if (existingSession.status === 'booked') {
      payment.metadata = {
        ...metadata,
        fulfilmentStatus: 'fulfilled',
        fulfilledAt: payment.metadata?.fulfilledAt || paidAt
      };

      await payment.save({ session: transaction });

      return {
        status: 'fulfilled',
        session: existingSession
      };
    }

    // Never turn an expired or cancelled hold into a new booking.
    if (
      existingSession.status !== 'pending' ||
      !existingSession.holdExpiresAt ||
      new Date(existingSession.holdExpiresAt) <= paidAt
    ) {
      payment.metadata = {
        ...metadata,
        fulfilmentStatus: 'requires_recovery',
        fulfilmentReason:
          existingSession.status === 'cancelled'
            ? 'session_hold_cancelled'
            : 'session_hold_expired'
      };

      await payment.save({ session: transaction });

      return {
        status: 'requires_recovery',
        reason: payment.metadata.fulfilmentReason,
        session: existingSession
      };
    }

    const confirmedSession = await Session.findOneAndUpdate(
      {
        _id: existingSession._id,
        payment_id: payment._id,
        status: 'pending',
        holdExpiresAt: { $gt: paidAt }
      },
      {
        $set: {
          status: 'booked',
          holdExpiresAt: null
        }
      },
      {
        new: true,
        session: transaction
      }
    );

    if (!confirmedSession) {
      payment.metadata = {
        ...metadata,
        fulfilmentStatus: 'requires_recovery',
        fulfilmentReason: 'session_hold_changed'
      };

      await payment.save({ session: transaction });

      return {
        status: 'requires_recovery',
        reason: 'session_hold_changed'
      };
    }

    payment.metadata = {
      ...metadata,
      fulfilmentStatus: 'fulfilled',
      fulfilledAt: paidAt
    };

    await payment.save({ session: transaction });

    return {
      status: 'fulfilled',
      session: confirmedSession
    };
  }

  // A package is activated only after its payment has been captured.
  if (payment.purpose === 'package') {
    if (!payment.package_id || !payment.client_id) {
      payment.metadata = {
        ...metadata,
        fulfilmentStatus: 'requires_recovery',
        fulfilmentReason: 'missing_package_or_client_reference'
      };

      await payment.save({ session: transaction });

      return {
        status: 'requires_recovery',
        reason: 'missing_package_or_client_reference'
      };
    }

    // Unique payment_id on ClientPackage makes this idempotent.
    let clientPackage = await ClientPackage.findOne({
      payment_id: payment._id
    }).session(transaction);

    if (!clientPackage) {
      // Prefer the immutable snapshot stored when checkout was created.
      // Fall back to the package record for older payment records.
      let snapshot = metadata.packageSnapshot;

      if (
        !snapshot ||
        !Number.isInteger(Number(snapshot.sessions)) ||
        !Number.isInteger(Number(snapshot.validityDays)) ||
        Number(snapshot.sessions) < 1 ||
        Number(snapshot.validityDays) < 1
      ) {
        const packageRecord = await Package.findOne({
          _id: payment.package_id,
          therapist_id: payment.therapist_id
        }).session(transaction);

        if (packageRecord) {
          snapshot = {
            name: packageRecord.name,
            sessions: packageRecord.sessions,
            validityDays: packageRecord.validityDays,
            price: packageRecord.price
          };
        }
      }

      if (!snapshot) {
        payment.metadata = {
          ...metadata,
          fulfilmentStatus: 'requires_recovery',
          fulfilmentReason: 'package_snapshot_not_found'
        };

        await payment.save({ session: transaction });

        return {
          status: 'requires_recovery',
          reason: 'package_snapshot_not_found'
        };
      }

      const totalSessions = Number(snapshot.sessions);
      const validityDays = Number(snapshot.validityDays);

      if (
        !Number.isInteger(totalSessions) ||
        totalSessions < 1 ||
        !Number.isInteger(validityDays) ||
        validityDays < 1
      ) {
        payment.metadata = {
          ...metadata,
          fulfilmentStatus: 'requires_recovery',
          fulfilmentReason: 'invalid_package_snapshot'
        };

        await payment.save({ session: transaction });

        return {
          status: 'requires_recovery',
          reason: 'invalid_package_snapshot'
        };
      }

      const expiresAt = new Date(
        paidAt.getTime() + validityDays * 24 * 60 * 60 * 1000
      );

      const created = await ClientPackage.create(
        [{
          therapist_id: payment.therapist_id,
          client_id: payment.client_id,
          package_id: payment.package_id,
          payment_id: payment._id,
          totalSessions,
          remainingSessions: totalSessions,
          usedSessions: 0,
          purchasedPrice: Number(
            snapshot.price ?? payment.net_amount ?? payment.amount
          ),
          activatedAt: paidAt,
          expiresAt,
          status: 'active'
        }],
        { session: transaction }
      );

      clientPackage = created[0];
    }

    payment.metadata = {
      ...metadata,
      fulfilmentStatus: 'fulfilled',
      fulfilledAt: payment.metadata?.fulfilledAt || paidAt
    };

    await payment.save({ session: transaction });

    return {
      status: 'fulfilled',
      clientPackage
    };
  }

  // Generic manual payments do not represent a session or package purchase.
  return {
    status: 'not_required'
  };
}
