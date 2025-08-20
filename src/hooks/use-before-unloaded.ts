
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

        const handleClick = (event: Event) => {
             // Let the dialog handle its own button clicks
            if ((event.target as HTMLElement).closest('[role="alertdialog"]')) {
                return;
            }

            const target = event.target as HTMLElement;
            const link = target.closest('a');

            if (link && link.href && isDirty) {
                 const destination = new URL(link.href);
                 const current = new URL(window.location.href);

                // Check if it's an internal navigation to a different path
                if (destination.origin === current.origin && destination.pathname !== current.pathname) {
                    event.preventDefault();
                    event.stopPropagation();
                    showDialog(destination.pathname);
                }
            }
        };

        window.addEventListener('beforeunload', handleBeforeUnload);
        document.addEventListener('click', handleClick, true); // Use capture phase

        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
            document.removeEventListener('click', handleClick, true);
        };
    }, [isDirty, showDialog]);

    return UnsavedChangesConfirmationDialog;
};

export default useBeforeUnload;
