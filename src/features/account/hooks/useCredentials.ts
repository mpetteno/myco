/* The email and passwords typed into the sign-in and sign-up form. */

import { useState } from 'react';

/** The fields of the form, their setters, and a way to empty both password fields. */
export type Credentials = {
  email: string;
  password: string;
  confirmation: string;
  setEmail: (value: string) => void;
  setPassword: (value: string) => void;
  setConfirmation: (value: string) => void;
  clearPasswords: () => void;
};

export function useCredentials(): Credentials {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');

  function clearPasswords() {
    setPassword('');
    setConfirmation('');
  }

  return { email, password, confirmation, setEmail, setPassword, setConfirmation, clearPasswords };
}
