
"use client";

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { UnsavedChangesDialog } from '@/components/ui/unsaved-changes-dialog';

export const useUnsavedChanges = (isDirty: boolean) => {
  const router = useRouter();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [nextPath, setNextPath] = useState<string | null>(null);

  const showDialog = useCallback((path: string) => {
    if (isDirty) {
      setNextPath(path);
      setIsDialogOpen(true);
    } else {
      router.push(path);
    }
  }, [isDirty, router]);

  const handleConfirm = () => {
    if (nextPath) {
      // This is a bit of a trick: we set a flag to bypass our own check
      // temporarily, navigate, and then reset.
      (window as any).__shouldBypassUnsavedChanges = true;
      router.push(nextPath);
    }
    setIsDialogOpen(false);
  };

  const handleCancel = () => {
    setIsDialogOpen(false);
    setNextPath(null);
  };

  const UnsavedChangesConfirmationDialog = (
    <UnsavedChangesDialog
      isOpen={isDialogOpen}
      onConfirm={handleConfirm}
      onCancel={handleCancel}
    />
  );
  
  return { showDialog, UnsavedChangesConfirmationDialog };
};

    