
import { createContext, useContext, useState } from 'react';
import api from '../api/axiosInstance';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [therapist, setTherapist] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('unfazed_user'));
    } catch {
      return null;
    }
  });

  const login = async (data, mode = 'login') => {
    const { data: result } = await api.post(`/auth/${mode}`, data);

    localStorage.setItem('unfazed_token', result.token);
    localStorage.setItem(
      'unfazed_user',
      JSON.stringify(result.therapist)
    );

    setTherapist(result.therapist);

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
