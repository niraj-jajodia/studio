
"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "./ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { useToast } from "@/hooks/use-toast";

interface CalculatorProps {
  isOpen: boolean;
  onClose: () => void;
}

const MAX_MEMORY = 20;

export function CalculatorComponent({ isOpen, onClose }: CalculatorProps) {
  const [display, setDisplay] = React.useState("0");
  const [operator, setOperator] = React.useState<string | null>(null);
  const [previousValue, setPreviousValue] = React.useState<number | null>(null);
  const [waitingForOperand, setWaitingForOperand] = React.useState(false);
  const [memory, setMemory] = React.useState(0);
  const [history, setHistory] = React.useState<string[]>([]);
  const { toast } = useToast();

  const inputDigit = (digit: string) => {
    if (waitingForOperand) {
      setDisplay(digit);
      setWaitingForOperand(false);
    } else {
      setDisplay(display === "0" ? digit : display + digit);
    }
  };
  
  const inputDecimal = () => {
    if (!display.includes('.')) {
      setDisplay(display + '.');
      setWaitingForOperand(false);
    }
  };

  const clearDisplay = () => {
    setDisplay("0");
    setOperator(null);
    setPreviousValue(null);
    setWaitingForOperand(false);
  };

  const performOperation = (nextOperator: string) => {
    const inputValue = parseFloat(display);

    if (previousValue === null) {
      setPreviousValue(inputValue);
    } else if (operator) {
      const result = calculate(previousValue, inputValue, operator);
      const resultString = String(result);
      setDisplay(resultString);
      setPreviousValue(result);
      addToHistory(`${previousValue} ${operator} ${inputValue} = ${resultString}`);
    }

    setWaitingForOperand(true);
    setOperator(nextOperator);
  };
  
  const calculate = (prev: number, current: number, op: string): number => {
    switch (op) {
      case '+': return prev + current;
      case '-': return prev - current;
      case '*': return prev * current;
      case '/': return prev / current;
      default: return current;
    }
  };

  const handleEquals = () => {
    const inputValue = parseFloat(display);
    if (operator && previousValue !== null) {
      const result = calculate(previousValue, inputValue, operator);
      const resultString = String(result);
      setDisplay(resultString);
      addToHistory(`${previousValue} ${operator} ${inputValue} = ${resultString}`);
      setPreviousValue(null); // Reset for new calculations
      setOperator(null);
      setWaitingForOperand(true);
    }
  };

  const addToHistory = (entry: string) => {
    setHistory(prev => [entry, ...prev.slice(0, MAX_MEMORY - 1)]);
  };

  const handleMemory = (memOp: 'M+' | 'M-' | 'MR' | 'MC') => {
    const currentValue = parseFloat(display);
    switch (memOp) {
      case 'M+': setMemory(memory + currentValue); break;
      case 'M-': setMemory(memory - currentValue); break;
      case 'MR': setDisplay(String(memory)); break;
      case 'MC': setMemory(0); break;
    }
    if (memOp !== 'MR') {
        toast({ title: "Memory", description: `Value ${memOp === 'MC' ? 0 : memory} stored.`});
    }
    setWaitingForOperand(true); // Get ready for new number input
  };
  
  const handleCopy = (value: string) => {
      navigator.clipboard.writeText(value.split(' = ')[1] || value);
      toast({ description: "Copied to clipboard!"});
  }


  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-xs">
        <DialogHeader>
          <DialogTitle>Calculator</DialogTitle>
        </DialogHeader>
        <Tabs defaultValue="calculator">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="calculator">Calculator</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
          </TabsList>
          <TabsContent value="calculator">
            <div className="space-y-2 py-4">
              <Input
                readOnly
                value={display}
                className="text-right text-2xl h-12 font-mono"
              />
              <div className="grid grid-cols-4 gap-2">
                <Button onClick={() => handleMemory('MC')}>MC</Button>
                <Button onClick={() => handleMemory('MR')}>MR</Button>
                <Button onClick={() => handleMemory('M-')}>M-</Button>
                <Button variant="destructive" onClick={() => handleMemory('M+')}>M+</Button>

                <Button onClick={clearDisplay}>C</Button>
                <Button onClick={() => performOperation('/')}>÷</Button>
                <Button onClick={() => performOperation('*')}>×</Button>
                <Button onClick={() => performOperation('-')}>−</Button>

                <Button onClick={() => inputDigit('7')}>7</Button>
                <Button onClick={() => inputDigit('8')}>8</Button>
                <Button onClick={() => inputDigit('9')}>9</Button>
                <Button onClick={() => performOperation('+')} className="row-span-2">+</Button>
                
                <Button onClick={() => inputDigit('4')}>4</Button>
                <Button onClick={() => inputDigit('5')}>5</Button>
                <Button onClick={() => inputDigit('6')}>6</Button>
                
                <Button onClick={() => inputDigit('1')}>1</Button>
                <Button onClick={() => inputDigit('2')}>2</Button>
                <Button onClick={() => inputDigit('3')}>3</Button>
                <Button variant="secondary" onClick={handleEquals} className="row-span-2">=</Button>

                <Button onClick={() => inputDigit('0')} className="col-span-2">0</Button>
                <Button onClick={inputDecimal}>.</Button>
              </div>
            </div>
          </TabsContent>
          <TabsContent value="history">
            <ScrollArea className="h-72 w-full mt-4">
               {history.length > 0 ? (
                    <div className="space-y-2 p-2">
                        {history.map((entry, index) => (
                           <div key={index} className="text-sm p-2 rounded-md bg-muted hover:bg-muted/80 cursor-pointer" onClick={() => handleCopy(entry)}>
                               {entry}
                           </div>
                        ))}
                    </div>
               ) : (
                    <div className="text-center text-sm text-muted-foreground p-8">
                        No history yet.
                    </div>
               )}
            </ScrollArea>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
