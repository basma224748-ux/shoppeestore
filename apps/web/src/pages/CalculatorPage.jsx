import React, { useState, useCallback } from 'react';
import { Helmet } from 'react-helmet';
import { Delete, RotateCcw } from 'lucide-react';
import AppShell from '@/components/AppShell';

const CalculatorPage = () => {
    const [display, setDisplay] = useState('0');
    const [previousValue, setPreviousValue] = useState(null);
    const [operation, setOperation] = useState(null);
    const [waitingForOperand, setWaitingForOperand] = useState(false);
    const [history, setHistory] = useState([]);

    const inputDigit = useCallback(
        (digit) => {
            if (waitingForOperand) {
                setDisplay(String(digit));
                setWaitingForOperand(false);
            } else {
                setDisplay(display === '0' ? String(digit) : display + digit);
            }
        },
        [display, waitingForOperand],
    );

    const inputDecimal = useCallback(() => {
        if (waitingForOperand) {
            setDisplay('0.');
            setWaitingForOperand(false);
            return;
        }
        if (!display.includes('.')) {
            setDisplay(display + '.');
        }
    }, [display, waitingForOperand]);

    const clear = useCallback(() => {
        setDisplay('0');
        setPreviousValue(null);
        setOperation(null);
        setWaitingForOperand(false);
    }, []);

    const backspace = useCallback(() => {
        if (display.length === 1 || (display.length === 2 && display[0] === '-')) {
            setDisplay('0');
        } else {
            setDisplay(display.slice(0, -1));
        }
    }, [display]);

    const performOperation = useCallback(
        (nextOp) => {
            const inputValue = parseFloat(display);

            if (previousValue === null) {
                setPreviousValue(inputValue);
            } else if (operation) {
                const currentValue = previousValue;
                let result;

                switch (operation) {
                    case '+':
                        result = currentValue + inputValue;
                        break;
                    case '-':
                        result = currentValue - inputValue;
                        break;
                    case '×':
                        result = currentValue * inputValue;
                        break;
                    case '÷':
                        result = inputValue !== 0 ? currentValue / inputValue : 'Error';
                        break;
                    default:
                        result = inputValue;
                }

                if (result !== 'Error') {
                    const historyEntry = `${currentValue} ${operation} ${inputValue} = ${result}`;
                    setHistory((prev) => [historyEntry, ...prev].slice(0, 10));
                    setDisplay(String(result));
                    setPreviousValue(result);
                } else {
                    setDisplay('Error');
                    setPreviousValue(null);
                }
            }

            setWaitingForOperand(true);
            setOperation(nextOp);
        },
        [display, previousValue, operation],
    );

    const calculate = useCallback(() => {
        if (!operation || previousValue === null) return;
        performOperation(null);
    }, [operation, previousValue, performOperation]);

    const toggleSign = useCallback(() => {
        const value = parseFloat(display);
        setDisplay(String(value * -1));
    }, [display]);

    const percentage = useCallback(() => {
        const value = parseFloat(display);
        setDisplay(String(value / 100));
    }, [display]);

    const buttons = [
        [
            { label: 'AC', action: clear, type: 'function' },
            { label: '±', action: toggleSign, type: 'function' },
            { label: '%', action: percentage, type: 'function' },
            { label: '÷', action: () => performOperation('÷'), type: 'operator' },
        ],
        [
            { label: '7', action: () => inputDigit(7), type: 'number' },
            { label: '8', action: () => inputDigit(8), type: 'number' },
            { label: '9', action: () => inputDigit(9), type: 'number' },
            { label: '×', action: () => performOperation('×'), type: 'operator' },
        ],
        [
            { label: '4', action: () => inputDigit(4), type: 'number' },
            { label: '5', action: () => inputDigit(5), type: 'number' },
            { label: '6', action: () => inputDigit(6), type: 'number' },
            { label: '-', action: () => performOperation('-'), type: 'operator' },
        ],
        [
            { label: '1', action: () => inputDigit(1), type: 'number' },
            { label: '2', action: () => inputDigit(2), type: 'number' },
            { label: '3', action: () => inputDigit(3), type: 'number' },
            { label: '+', action: () => performOperation('+'), type: 'operator' },
        ],
        [
            { label: '0', action: () => inputDigit(0), type: 'number wide' },
            { label: '.', action: inputDecimal, type: 'number' },
            { label: '=', action: calculate, type: 'equals' },
        ],
    ];

    const getButtonClasses = (type) => {
        switch (type) {
            case 'operator':
                return 'bg-primary text-white font-bold active:scale-95';
            case 'equals':
                return 'brand-gradient text-white font-bold active:scale-95';
            case 'function':
                return 'bg-secondary text-secondary-foreground font-semibold active:scale-95';
            default:
                return 'bg-background text-foreground font-medium active:scale-95 hover:bg-muted';
        }
    };

    return (
        <AppShell title="Calculadora">
            <Helmet>
                <title>Calculadora — Shopee</title>
                <meta name="description" content="Calculadora simples para cálculos rápidos." />
            </Helmet>

            <div className="flex flex-col gap-4 p-4">
                {/* Display */}
                <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>
                            {previousValue !== null
                                ? `${previousValue} ${operation || ''}`
                                : ''}
                        </span>
                        <button
                            onClick={backspace}
                            className="rounded-full p-1 text-muted-foreground hover:bg-muted active:scale-95"
                            aria-label="Backspace"
                        >
                            <Delete className="h-4 w-4" />
                        </button>
                    </div>
                    <div
                        className={`mt-2 text-right font-bold tracking-tight ${
                            display.length > 12 ? 'text-2xl' : display.length > 8 ? 'text-3xl' : 'text-4xl'
                        }`}
                    >
                        {display}
                    </div>
                </div>

                {/* Button Grid */}
                <div className="grid gap-2">
                    {buttons.map((row, i) => (
                        <div key={i} className="grid grid-cols-4 gap-2">
                            {row.map((btn) => (
                                <button
                                    key={btn.label}
                                    onClick={btn.action}
                                    className={`flex h-14 items-center justify-center rounded-xl text-lg transition-transform ${
                                        btn.type.includes('wide') ? 'col-span-2' : ''
                                    } ${getButtonClasses(btn.type)}`}
                                >
                                    {btn.label}
                                </button>
                            ))}
                        </div>
                    ))}
                </div>

                {/* History */}
                {history.length > 0 && (
                    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
                        <div className="mb-2 flex items-center justify-between">
                            <h3 className="text-sm font-bold text-foreground">Histórico</h3>
                            <button
                                onClick={() => setHistory([])}
                                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground active:scale-95"
                            >
                                <RotateCcw className="h-3 w-3" />
                                Limpar
                            </button>
                        </div>
                        <ul className="space-y-1">
                            {history.map((entry, idx) => (
                                <li key={idx} className="text-sm text-muted-foreground">
                                    {entry}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        </AppShell>
    );
};

export default CalculatorPage;
