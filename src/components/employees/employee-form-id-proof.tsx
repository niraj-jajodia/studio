
"use client";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PlusCircle, Trash2, File, Download } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Link from "next/link";
import type { Control, useFieldArray } from "react-hook-form";
import type { EmployeeFormValues } from "@/lib/employee-schema";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../ui/tooltip";
import { ProductConfig } from "@/lib/types";

type IdProofField = ReturnType<typeof useFieldArray<EmployeeFormValues, "idProofs", "id">>['fields'][number];

interface IdProofProps {
    form: { control: Control<EmployeeFormValues> };
    productConfig: ProductConfig | null;
    fields: IdProofField[];
    onAppend: () => void;
    onRemove: (index: number) => void;
    isDisabled: boolean;
}

export function EmployeeFormIdProof({ form, productConfig, fields, onAppend, onRemove, isDisabled }: IdProofProps) {
    const idProofOptions = productConfig?.idProofOptions || [
        { id: '1', value: 'Aadhar Card' },
        { id: '2', value: 'PAN Card' },
        { id: '3', value: 'Passport' },
        { id: '4', value: 'Driving License' },
    ];
    
    return (
        <fieldset disabled={isDisabled} className="group">
            <Card className="group-disabled:opacity-50 group-disabled:cursor-not-allowed">
                <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                        <CardTitle>Identification Proof</CardTitle>
                        <CardDescription>Add one or more identification documents.</CardDescription>
                    </div>
                    <Button type="button" size="sm" onClick={onAppend}>
                        <PlusCircle className="mr-2 h-4 w-4" />
                        Add Document
                    </Button>
                </CardHeader>
                <CardContent className="space-y-4">
                    {fields.length === 0 && (
                        <div className="text-center text-muted-foreground p-4">No documents added.</div>
                    )}
                    {fields.map((field, index) => (
                        <div key={field.id} className="p-4 border rounded-lg space-y-4 relative">
                            <Button type="button" variant="ghost" size="icon" className="absolute top-1 right-1" onClick={() => onRemove(index)}>
                                <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                    control={form.control}
                                    name={`idProofs.${index}.type`}
                                    render={({ field: { onChange, value } }) => (
                                        <FormItem>
                                            <FormLabel>Document Type</FormLabel>
                                            <Select onValueChange={onChange} defaultValue={value}>
                                                <FormControl><SelectTrigger><SelectValue placeholder="Select a document type" /></SelectTrigger></FormControl>
                                                <SelectContent className="h-auto max-h-96">
                                                    {idProofOptions.map(opt => <SelectItem key={opt.id} value={opt.value}>{opt.value}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name={`idProofs.${index}.file`}
                                    render={({ field: { onChange, value, ...fieldProps} }) => (
                                        <FormItem>
                                            <FormLabel>Upload Document</FormLabel>
                                            <FormControl>
                                                <Input type="file" onChange={(e) => onChange(e.target.files?.[0])} accept="image/*,.pdf" {...fieldProps} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                            {fields[index].url && (
                                <div className="flex items-center gap-2">
                                    <File className="h-4 w-4 text-muted-foreground" />
                                    <span className="text-sm text-muted-foreground">Current:</span>
                                    <Button asChild variant="link" size="sm" className="p-0 h-auto">
                                        <Link href={fields[index].url} target="_blank" rel="noopener noreferrer">
                                            {fields[index].fileName} <Download className="ml-2 h-3 w-3" />
                                        </Link>
                                    </Button>
                                </div>
                            )}
                        </div>
                    ))}
                </CardContent>
            </Card>
        </fieldset>
    );
}
