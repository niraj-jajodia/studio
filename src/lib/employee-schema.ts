
"use client";

import * as z from "zod";

export const idProofSchema = z.object({
    id: z.string(),
    type: z.enum(['Aadhar Card', 'PAN Card', 'Passport', 'Driving License'], { required_error: "Document type is required." }),
    url: z.string(),
    fileName: z.string(),
    file: z.instanceof(File).optional(),
});

export const employeeSchema = z.object({
    firstName: z.string().min(1, "First name is required"),
    middleName: z.string().optional(),
    lastName: z.string().min(1, "Last name is required"),
    dateOfBirth: z.date({ required_error: "Date of birth is required." }),
    gender: z.enum(['Male', 'Female', 'Other'], { required_error: "Gender is required." }),
    fatherName: z.string().optional(),
    motherName: z.string().optional(),
    residentialAddress: z.string().optional(),
    photoURL: z.string().optional(),
    contactNumber: z.string().optional(),
    email: z.string().email({ message: "Invalid email address." }),
    password: z.string()
      .min(6, "Password must be at least 6 characters.")
      .refine((value) => /[A-Z]/.test(value), "Password must contain an uppercase letter.")
      .refine((value) => /[a-z]/.test(value), "Password must contain a lowercase letter.")
      .refine((value) => /[0-9]/.test(value), "Password must contain a number.")
      .optional()
      .or(z.literal('')),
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
}).refine((data) => {
    // Make password required only when adding a new employee. We're checking a field that only exists on edit.
    const isEditMode = data.idProofs.some(p => p.url); // A simple heuristic for edit mode
    if (!isEditMode && data.email && !data.password) {
      return false;
    }
    return true;
  }, {
    message: "Password is required for new employees.",
    path: ["password"],
});


export type EmployeeFormValues = z.infer<typeof employeeSchema>;
