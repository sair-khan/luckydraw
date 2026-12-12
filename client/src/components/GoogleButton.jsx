import { useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { getError } from '../api/client.js';

export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

let scriptPromise = null;
function loadGoogleScript() {
  if (window.google && window.google.accounts) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.defer = true;
      s.onload = resolve;
      s.onerror = () => {
        scriptPromise = null;
        reject(new Error('load failed'));
      };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

/** Google's own "Sign in with Google" button. Google confirms the email, so only real Google accounts get in. */
export default function GoogleButton({ text = 'continue_with', onDone, onError }) {
  const { googleLogin } = useAuth();
  const holder = useRef(null);
  const latest = useRef({ onDone, onError });
  latest.current = { onDone, onError };

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return undefined;
    let cancelled = false;
    loadGoogleScript()
      .then(() => {
        if (cancelled || !holder.current) return;
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: async (response) => {
            try {
              const user = await googleLogin(response.credential);
              latest.current.onDone(user);
            } catch (err) {
              latest.current.onError(getError(err));
            }
          },
        });
        window.google.accounts.id.renderButton(holder.current, {
          theme: 'filled_black',
          size: 'large',
          shape: 'pill',
          text,
          width: 300,
        });
      })
      .catch(() => latest.current.onError('Could not load Google sign-in. Check your internet connection and try again.'));
    return () => {
      cancelled = true;
    };
  }, [googleLogin, text]);

  if (!GOOGLE_CLIENT_ID) return null;
  return <div ref={holder} className="flex min-h-[44px] justify-center" />;
}
