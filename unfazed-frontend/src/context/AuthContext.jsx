
import {
  createContext,
  useContext,
  useEffect,
  useState
} from 'react';

import api from '../api/axiosInstance';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [therapist, setTherapist] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const verifySession = async () => {
      const token = localStorage.getItem('unfazed_token');

      let cachedTherapist = null;

      try {
        cachedTherapist = JSON.parse(
          localStorage.getItem('unfazed_user')
        );
      } catch {
        localStorage.removeItem('unfazed_user');
      }

      if (!token) {
        localStorage.removeItem('unfazed_user');

        if (!cancelled) {
          setTherapist(null);
          setLoading(false);
        }

        return;
      }

      try {
        const { data } = await api.get('/auth/me');

        if (cancelled) return;

        setTherapist(data.therapist);

        localStorage.setItem(
          'unfazed_user',
          JSON.stringify(data.therapist)
        );
      } catch (error) {
        if (cancelled) return;

        const status = error.response?.status;

        if (status === 401 || status === 403) {
          localStorage.removeItem('unfazed_token');
          localStorage.removeItem('unfazed_user');
          setTherapist(null);
        } else {
          // Keep the cached session if the server is temporarily unavailable.
          setTherapist(cachedTherapist);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    verifySession();

    return () => {
      cancelled = true;
    };
  }, []);

  const login = async (data, mode = 'login') => {
    const { data: result } = await api.post(`/auth/${mode}`, data);

    localStorage.setItem('unfazed_token', result.token);

    localStorage.setItem(
      'unfazed_user',
      JSON.stringify(result.therapist)
    );

    setTherapist(result.therapist);
    setLoading(false);

    return result;
  };

  const updateTherapist = (updatedTherapist) => {
    localStorage.setItem(
      'unfazed_user',
      JSON.stringify(updatedTherapist)
    );

    setTherapist(updatedTherapist);
  };

  const logout = () => {
    localStorage.removeItem('unfazed_token');
    localStorage.removeItem('unfazed_user');

    setTherapist(null);
  };

  return (
    <AuthContext.Provider
      value={{
        therapist,
        loading,
        login,
        logout,
        updateTherapist
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
