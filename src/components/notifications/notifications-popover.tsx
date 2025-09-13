

"use client";

import * as React from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Bell, Loader2, CheckCheck, AlertTriangle } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { getNotificationsForUser, markAllNotificationsAsRead, markNotificationAsRead } from "@/data/firebase-data";
import { Notification } from "@/lib/types";
import { ScrollArea } from "../ui/scroll-area";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { useRouter } from "next/navigation";
import { Tooltip, TooltipProvider, TooltipContent, TooltipTrigger } from "../ui/tooltip";

interface NotificationsPopoverProps {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
}

export function NotificationsPopover({ isOpen, onOpenChange }: NotificationsPopoverProps) {
    const { user, setIsNavigating } = useAuth();
    const router = useRouter();
    const [notifications, setNotifications] = React.useState<Notification[]>([]);
    const [loading, setLoading] = React.useState(true);

    const unreadCount = React.useMemo(() => notifications.filter(n => !n.read).length, [notifications]);

    const fetchNotifications = React.useCallback(async () => {
        if (!user) return;
        setLoading(true);
        try {
            const fetchedNotifications = await getNotificationsForUser(user.uid);
            setNotifications(fetchedNotifications);
        } catch(e) {
            console.error("Failed to fetch notifications:", e);
        } finally {
            setLoading(false);
        }
    }, [user]);

    // Fetch notifications when the component mounts for the first time with a user
    React.useEffect(() => {
        if (user) {
            fetchNotifications();
        }
    }, [user, fetchNotifications]);

    // Also refetch when the popover is opened to get the latest
    React.useEffect(() => {
        if (user && isOpen) {
            fetchNotifications();
        }
    }, [user, isOpen, fetchNotifications]);

    const handleNotificationClick = async (notification: Notification) => {
        if (!user) return;
        setIsNavigating(true);
        onOpenChange(false);
        if(notification.orderId) {
            router.push(`/orders/${notification.orderId}/edit`);
        }
        if (notification.documentId) {
            router.push(`/certificates`);
        }
        
        if (!notification.read) {
            await markNotificationAsRead(user.uid, notification.id);
            // Optimistically update the UI
            setNotifications(prev => prev.map(n => n.id === notification.id ? { ...n, read: true } : n));
        }
    };

    const handleMarkAllRead = async () => {
        if (!user || unreadCount === 0) return;
        await markAllNotificationsAsRead(user.uid);
        setNotifications(prev => prev.map(n => ({...n, read: true})));
    };


    return (
         <Popover open={isOpen} onOpenChange={onOpenChange}>
            <TooltipProvider>
                <Tooltip>
                    <TooltipTrigger asChild>
                         <PopoverTrigger asChild>
                            <Button variant="ghost" size="icon" className={cn("relative text-black dark:text-white", unreadCount > 0 && "bg-destructive/80 hover:bg-destructive/90 text-destructive-foreground animate-pulse")}>
                                <Bell />
                            </Button>
                        </PopoverTrigger>
                    </TooltipTrigger>
                    <TooltipContent>
                        <p>Notifications (Shift+N)</p>
                    </TooltipContent>
                </Tooltip>
            </TooltipProvider>
            <PopoverContent className="w-80" align="end">
                <div className="flex items-center justify-between pb-2 border-b">
                    <h4 className="font-medium text-sm">Notifications</h4>
                    {unreadCount > 0 && (
                         <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                     <Button variant="ghost" size="sm" onClick={handleMarkAllRead}>
                                        <CheckCheck className="h-4 w-4" />
                                     </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                    <p>Mark all as read</p>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                    )}
                </div>
                 {loading ? (
                    <div className="flex items-center justify-center p-8"><Loader2 className="h-6 w-6 animate-spin" /></div>
                ) : (
                    <ScrollArea className="h-96">
                        {notifications.length === 0 ? (
                            <div className="text-center text-sm text-muted-foreground py-8">
                                You have no notifications.
                            </div>
                        ) : (
                            <div className="space-y-1 py-2">
                                {notifications.map(notification => (
                                    <button
                                        key={notification.id}
                                        className={cn(
                                            "block w-full text-left p-2 rounded-md transition-colors hover:bg-accent",
                                            !notification.read && "bg-accent/50"
                                        )}
                                        onClick={() => handleNotificationClick(notification)}
                                    >
                                        <p className="text-sm font-medium flex items-center gap-1.5">
                                            {notification.isCritical && <AlertTriangle className="h-4 w-4 text-destructive" />}
                                            {notification.title}
                                        </p>
                                        <p className="text-xs text-muted-foreground">{notification.message}</p>
                                        <p className="text-xs text-muted-foreground mt-1">
                                            {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
                                        </p>
                                    </button>
                                ))}
                            </div>
                        )}
                    </ScrollArea>
                )}
            </PopoverContent>
        </Popover>
    )
}
