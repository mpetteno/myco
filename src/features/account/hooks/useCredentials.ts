/* The email and passwords typed into the sign-in and sign-up form. */

import { useState } from 'react';

/** The fields of the form, what is typed into each, and a way to empty both password fields. */
export type Credentials = {
  email: string;
  password: string;
  confirmation: string;
  typeEmail: (value: string) => void;
  typePassword: (value: string) => void;
  typeConfirmation: (value: string) => void;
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

  return {
    email,
    password,
    confirmation,
    typeEmail: (value) => setEmail(value),
    typePassword: (value) => setPassword(value),
    typeConfirmation: (value) => setConfirmation(value),
    clearPasswords,
  };
}
