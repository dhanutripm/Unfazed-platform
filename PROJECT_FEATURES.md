# Feature map

| PDF module | Included implementation |
|---|---|
| 1 Foundations | Therapist register/login, bcrypt, JWT, profile editor, unique slug, `/t/:slug` public page |
| 2 Scheduling | Availability model/API, session booking API, overlap prevention, schedule screen |
| 3 CRM & intake | Client model, list/create API, public lead request with consent checkbox; extend intake schema as needed |
| 4 Payments | Payment/package models, payment records, invoice PDF endpoint; Razorpay client initialization and test-mode integration point |
| 5 Documentation | Private/shared note model, therapist note API, shared-only client notes endpoint |
| 6 Communication | Socket.io rooms/messages/typing events, notification event stub |
| 7 Entitlements & analytics | Tier config model, centralized canAccess/requireFeature service, MongoDB aggregation analytics endpoint |

The public marketing page follows the current official site's broad content structure (hero, how it works, services, concerns, therapists, testimonials/quote, pricing, FAQs, CTA, footer) with original code and a similar calm editorial visual direction. Replace demo therapist names and placeholder profiles with authorized content only.
