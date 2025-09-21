"use client";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "../ui/scroll-area";
import { CheckCircle, Loader2, XCircle } from "lucide-react";

export type DebugStatus = 'running' | 'success' | 'failed';

interface DebugModalProps {
  isOpen: boolean;
  onClose: () => void;
  logs: string[];
  status: DebugStatus;
}

export function DebugModal({ isOpen, onClose, logs, status }: DebugModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {status === 'running' && <Loader2 className="h-5 w-5 animate-spin text-primary" />}
            {status === 'success' && <CheckCircle className="h-5 w-5 text-green-500" />}
            {status === 'failed' && <XCircle className="h-5 w-5 text-destructive" />}
            <span>Submission Process Debugger</span>
          </DialogTitle>
          <DialogDescription>
            This modal shows the real-time steps of the submit process.
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-80 w-full rounded-md border p-4 font-mono text-xs">
          {logs.map((log, index) => (
            <div key={index} className="flex gap-2">
                <span className="text-muted-foreground">{String(index + 1).padStart(2, '0')}</span>
                <span className="whitespace-pre-wrap">{log}</span>
            </div>
          ))}
        </ScrollArea>
        <DialogFooter>
          <Button onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}