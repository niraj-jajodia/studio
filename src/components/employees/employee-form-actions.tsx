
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
            <TooltipProvider>
                 <Tooltip>
                    <TooltipTrigger asChild>
                        <Button asChild variant="outline" size="icon" onClick={onNavClick}>
                            <Link href="/accounts/staff" aria-label="Back to Staff List">
                                <ArrowLeft />
                            </Link>
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                        <p>Back to Staff List</p>
                    </TooltipContent>
                </Tooltip>
                {isEditMode && (
                    <>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button type="button" variant="destructive" size="icon" onClick={onDelete} disabled={isDeleting || isLocked}>
                                    {isDeleting ? <Loader2 className="animate-spin"/> : <Trash2/>}
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                                <p>Delete Employee</p>
                            </TooltipContent>
                        </Tooltip>
                         <Tooltip>
                            <TooltipTrigger asChild>
                                <Button type="button" variant="secondary" size="icon" onClick={onGenerateJoiningForm} disabled={isGeneratingForm || isLocked}>
                                    {isGeneratingForm ? <Loader2 className="animate-spin"/> : <FileText />}
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                                <p>Generate Joining Form</p>
                            </TooltipContent>
                        </Tooltip>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button type="button" variant="secondary" size="icon" onClick={onGenerateIdCard} disabled={isGeneratingCard || isLocked}>
                                    {isGeneratingCard ? <Loader2 className="animate-spin"/> : <CreditCard />}
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                                <p>Generate ID Card</p>
                            </TooltipContent>
                        </Tooltip>
                    </>
                )}
                 {employeeStatus === 'Draft' && (
                     <Tooltip>
                        <TooltipTrigger asChild>
                            <Button type="button" onClick={() => onStatusUpdate('Pending Approval to Join')} disabled={isSaving || isLocked || !isEditMode}>
                                {isSaving ? <Loader2 className="animate-spin" /> : <Send />}
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>Submit for Approval</p>
                        </TooltipContent>
                    </Tooltip>
                )}
                {employeeStatus === 'Pending Approval to Join' && userRole === 'Admin' && (
                    <Tooltip>
                        <TooltipTrigger asChild>
                             <Button type="button" onClick={() => onStatusUpdate('Active')} disabled={isSaving} className="bg-green-600 hover:bg-green-700">
                                {isSaving ? <Loader2 className="animate-spin" /> : <CheckCircle />}
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>Approve</p>
                        </TooltipContent>
                    </Tooltip>
                )}
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button type="button" onClick={onSaveChanges} disabled={isSaving || isLocked}>
                            {isSaving ? <Loader2 className="animate-spin" /> : <Save />}
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                        <p>Save Changes</p>
                    </TooltipContent>
                </Tooltip>
            </TooltipProvider>
        </div>
    );
}
