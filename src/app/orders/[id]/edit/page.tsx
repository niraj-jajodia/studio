
"use client";

import * as React from "react";
import { EditOrderClientPage } from "./edit-order-client-page";

export default function EditOrderPage({ params }: { params: { id: string } }) {
    const { id } = params;

    return (
        <EditOrderClientPage id={id} />
    );
}
