
"use client";

import { useEffect } from 'react';
import { useUnsavedChanges } from './use-unsaved-changes';

const useBeforeUnload = (isDirty: boolean) => {
    const { showDialog, UnsavedChangesConfirmationDialog } = useUnsavedChanges(isDirty);

    useEffect(() => {
        const handleBeforeUnload = (event: BeforeUnloadEvent) => {
            if (isDirty) {
                event.preventDefault();
                event.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
                return 'You have unsaved changes. Are you sure you want to leave?';
            }
        };

        window.addEventListener('beforeunload', handleBeforeUnload);

        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
        };
    }, [isDirty]);

    return UnsavedChangesConfirmationDialog;
};

export default useBeforeUnload;
