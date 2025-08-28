
"use client";

import { Button } from "@/components/ui/button";
import { EmployeeStatus, UserRole } from "@/lib/types";
import { ArrowLeft, CheckCircle, CreditCard, Loader2, Save, Send, Trash2, FileText } from "lucide-react";
import Link from "next/link";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../ui/tooltip";

interface EmployeeFormActionsProps {
    isEditMode: boolean;
    isSaving: boolean;
    isDeleting: boolean;
    isLocked: boolean;
    isGeneratingCard: boolean;
    isGeneratingForm: boolean;
    isGeneratingResignationForm: boolean;
    employeeStatus?: EmployeeStatus;
    userRole?: UserRole;
    onDelete: () => void;
    onGenerateIdCard: () => void;
    onGenerateJoiningForm: () => void;
    onGenerateResignationForm: () => void;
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
    isGeneratingResignationForm,
    employeeStatus,
    userRole,
    onDelete,
    onGenerateIdCard,
    onGenerateJoiningForm,
    onGenerateResignationForm,
    onStatusUpdate,
    onSaveChanges,
    onNavClick
}: EmployeeFormActionsProps) {
    return (
        <div className="flex gap-2 flex-wrap justify-end">
            <Button asChild variant="outline" size="sm" onClick={onNavClick}>
                <Link href="/accounts/staff">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Staff List
                </Link>
            </Button>
            {isEditMode && (
                <>
                    <Button type="button" variant="destructive" onClick={onDelete} disabled={isDeleting || isLocked}>
                        {isDeleting ? <Loader2 className="animate-spin"/> : <Trash2/>}
                        Delete
                    </Button>
                    <Button type="button" variant="secondary" onClick={onGenerateJoiningForm} disabled={isGeneratingForm || isLocked}>
                        {isGeneratingForm ? <Loader2 className="animate-spin"/> : <FileText />}
                        Joining Form
                    </Button>
                    <Button type="button" variant="secondary" onClick={onGenerateResignationForm} disabled={isGeneratingResignationForm || isLocked}>
                        {isGeneratingResignationForm ? <Loader2 className="animate-spin"/> : <FileText />}
                        Resignation Form
                    </Button>
                    <Button type="button" variant="secondary" onClick={onGenerateIdCard} disabled={isGeneratingCard || isLocked}>
                        {isGeneratingCard ? <Loader2 className="animate-spin"/> : <CreditCard />}
                        ID Card
                    </Button>
                </>
            )}
             {employeeStatus === 'Draft' && (
                 <Button type="button" onClick={() => onStatusUpdate('Pending Approval to Join')} disabled={isSaving || isLocked || !isEditMode}>
                    {isSaving ? <Loader2 className="animate-spin" /> : <Send />}
                    Submit for Approval
                </Button>
            )}
            {employeeStatus === 'Pending Approval to Join' && userRole === 'Admin' && (
                 <Button type="button" onClick={() => onStatusUpdate('Active')} disabled={isSaving} className="bg-green-600 hover:bg-green-700">
                    {isSaving ? <Loader2 className="animate-spin" /> : <CheckCircle />}
                    Approve
                </Button>
            )}
            <Button type="button" onClick={onSaveChanges} disabled={isSaving || isLocked}>
                {isSaving ? <Loader2 className="animate-spin" /> : <Save />}
                Save Changes
            </Button>
        </div>
    );
}
