
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { mockOrders } from "@/data/mock-data";
import { startOfMonth, endOfMonth, isWithinInterval } from "date-fns";

type BreakdownRow = {
    boardType: string;
    thickness: number;
    size: string;
    quantity: number;
}

export default function CompletedMonthBreakdownPage() {
    const now = new Date();
    const monthStart = startOfMonth(now);
    const monthEnd = endOfMonth(now);

    const completedThisMonthItems = mockOrders
        .filter((o) => o.status === "completed" && isWithinInterval(o.createdAt, { start: monthStart, end: monthEnd }))
        .flatMap((o) => o.items);

    const breakdown = completedThisMonthItems.reduce<Record<string, BreakdownRow>>((acc, item) => {
        const key = `${item.boardType}-${item.thickness}-${item.size}`;
        if (!acc[key]) {
            acc[key] = {
                boardType: item.boardType,
                thickness: item.thickness,
                size: item.size,
                quantity: 0,
            };
        }
        acc[key].quantity += item.quantity;
        return acc;
    }, {});

    const breakdownData = Object.values(breakdown).sort((a, b) => {
        if (a.boardType !== b.boardType) return a.boardType.localeCompare(b.boardType);
        if (a.thickness !== b.thickness) return a.thickness - b.thickness;
        return a.size.localeCompare(b.size);
    });

    return (
        <div className="flex flex-col gap-8">
            <PageHeader
                title="Completed Orders: This Month"
                description="A summary of all items from orders completed this month."
            />
            <Card>
                <CardHeader>
                    <CardTitle>Item Summary</CardTitle>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Board Type</TableHead>
                                <TableHead>Thickness</TableHead>
                                <TableHead>Size</TableHead>
                                <TableHead className="text-right">Total Quantity</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {breakdownData.length > 0 ? (
                                breakdownData.map((row) => (
                                    <TableRow key={`${row.boardType}-${row.thickness}-${row.size}`}>
                                        <TableCell>{row.boardType}</TableCell>
                                        <TableCell>{row.thickness}mm</TableCell>
                                        <TableCell>{row.size} ft</TableCell>
                                        <TableCell className="text-right font-medium">{row.quantity.toLocaleString()}</TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={4} className="text-center">No completed orders this month.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
