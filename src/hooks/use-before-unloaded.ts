
"use client"

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

const useBeforeUnload = (
  isDirty: boolean,
  message = 'You have unsaved changes. Are you sure you want to leave?'
) => {
  const router = useRouter();

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (isDirty) {
        event.preventDefault();
        event.returnValue = message;
        return message;
      }
    };

    const handleRouteChange = (url: string) => {
      if (isDirty && !window.confirm(message)) {
        router.events.emit('routeChangeError');
        throw 'routeChange Canceled';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    router.events.on('routeChangeStart', handleRouteChange);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      router.events.off('routeChangeStart', handleRouteChange);
    };
  }, [isDirty, message, router]);
};

export default useBeforeUnload;
