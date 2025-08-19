
"use client"

import { useEffect } from 'react';

const useBeforeUnload = (
  isDirty: boolean,
  message = 'You have unsaved changes. Are you sure you want to leave?'
) => {
  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (isDirty) {
        event.preventDefault();
        // Modern browsers show a generic message, but this is required for older ones.
        event.returnValue = message;
        return message;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isDirty, message]);
};

export default useBeforeUnload;
