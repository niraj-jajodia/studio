
"use client";

import { Button } from "@/components/ui/button";
import { EmployeeStatus, UserRole } from "@/lib/types";
import { ArrowLeft, CheckCircle, CreditCard, Loader2, Save, Send, Trash2, FileText } from "lucide-react";
import Link from "next/link";

interface EmployeeFormActionsProps {
    isEditMode: boolean;
    isSaving: boolean;
    isDeleting: boolean;
    isLocked: boolean;
    isGeneratingCard: boolean;
    isGeneratingForm: boolean;
    employeeStatus?: EmployeeStatus;
    userRole?: UserRole;
    onDelete: () => void;
    onGenerateIdCard: () => void;
    onGenerateJoiningForm: () => void;
    onStatusUpdate: (status: EmployeeStatus) => void;
    onSaveChanges: () => void;
    onNavClick: () => void;
}

export function EmployeeFormActions({
    isEditMode,
    isSaving,
    isDeleting,
    isLocked,
    isGeneratingCard,
    isGeneratingForm,
    employeeStatus,
    userRole,
    onDelete,
    onGenerateIdCard,
    onGenerateJoiningForm,
    onStatusUpdate,
    onSaveChanges,
    onNavClick
}: EmployeeFormActionsProps) {
    return (
        <div className="flex gap-2 flex-wrap justify-end">
            <Button asChild variant="outline" onClick={onNavClick}>
                <Link href="/accounts/staff">
                    <ArrowLeft />
                    <span>Back</span>
                </Link>
            </Button>
            {isEditMode && (
                <>
                    <Button type="button" variant="destructive" onClick={onDelete} disabled={isDeleting || isLocked}>
                        {isDeleting ? <Loader2 className="animate-spin"/> : <Trash2/>}
                        <span>Delete</span>
                    </Button>
                    <Button type="button" variant="secondary" onClick={onGenerateJoiningForm} disabled={isGeneratingForm || isLocked}>
                        {isGeneratingForm ? <Loader2 className="animate-spin"/> : <FileText />}
                        <span>Joining Form</span>
                    </Button>
                    <Button type="button" variant="secondary" onClick={onGenerateIdCard} disabled={isGeneratingCard || isLocked}>
                        {isGeneratingCard ? <Loader2 className="animate-spin"/> : <CreditCard />}
                        <span>ID Card</span>
                    </Button>
                </>
            )}
            {employeeStatus === 'Draft' && (
                 <Button type="button" onClick={() => onStatusUpdate('Pending Approval to Join')} disabled={isSaving || isLocked || !isEditMode}>
                    {isSaving ? <Loader2 className="animate-spin" /> : <Send />}
                    <span>Submit for Approval</span>
                </Button>
            )}
            {employeeStatus === 'Pending Approval to Join' && userRole === 'Admin' && (
                <Button type="button" onClick={() => onStatusUpdate('Active')} disabled={isSaving} className="bg-green-600 hover:bg-green-700">
                    {isSaving ? <Loader2 className="animate-spin" /> : <CheckCircle />}
                    <span>Approve</span>
                </Button>
            )}
            <Button type="button" onClick={onSaveChanges} disabled={isSaving || isLocked}>
                {isSaving ? <Loader2 className="animate-spin" /> : <Save />}
                <span>Save Changes</span>
            </Button>
        </div>
    );
}
