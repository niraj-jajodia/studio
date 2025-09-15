

"use client";

import * as z from "zod";

export const idProofSchema = z.object({
    id: z.string(),
    type: z.string().min(1, "Document type is required."),
    url: z.string(),
    fileName: z.string(),
    file: z.instanceof(File).optional(),
});

const emergencyContactSchema = z.object({
  fullName: z.string().optional(),
  address: z.string().optional(),
  contactNumber: z.string().optional(),
  relationship: z.string().optional(),
});

const previousEmploymentSchema = z.object({
  companyName: z.string().optional(),
  address: z.string().optional(),
  title: z.string().optional(),
  startDate: z.date().optional(),
  endDate: z.date().optional(),
});

export const employeeSchema = z.object({
    firstName: z.string().min(1, "First name is required"),
    middleName: z.string().optional(),
    lastName: z.string().min(1, "Last name is required"),
    locale: z.enum(['Local', 'Non-Local'], { required_error: "Locale is required." }).default('Local'),
    employmentType: z.enum(['Permanent', 'Contract'], { required_error: "Employment type is required." }).default('Permanent'),
    dateOfBirth: z.date({ required_error: "Date of birth is required." }),
    gender: z.enum(['Male', 'Female', 'Other'], { required_error: "Gender is required." }),
    maritalStatus: z.enum(['Single', 'Married', 'Other']).optional(),
    bloodGroup: z.string().optional(),
    fatherName: z.string().optional(),
    motherName: z.string().optional(),
    residentialAddress: z.string().optional(),
    photoURL: z.string().optional(),
    contactNumber: z.string().optional(),
    email: z.string().email({ message: "Invalid email address." }),
    employeeNumber: z.string().min(1, "Employee number is required"),
    jobTitle: z.string().min(1, "Job title is required"),
    dateOfJoining: z.date({ required_error: "Date of joining is required." }),
    referredBy: z.string().optional(),
    salary: z.coerce.number().min(0, "Salary cannot be negative").optional(),
    employeeStatus: z.enum(['Active', 'On Leave', 'Resigned', 'Draft', 'Pending Approval to Join']),
    accountHolderName: z.string().optional(),
    bankName: z.string().optional(),
    ifscCode: z.string().optional(),
    accountNumber: z.string().optional(),
    idProofs: z.array(idProofSchema),
    emergencyContact: emergencyContactSchema.optional(),
    previousEmployment: z.array(previousEmploymentSchema).optional(),
});


export type EmployeeFormValues = z.infer<typeof employeeSchema>;
