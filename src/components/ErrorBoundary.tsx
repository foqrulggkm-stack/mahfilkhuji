import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'একটি অপ্রত্যাশিত সমস্যা দেখা দিয়েছে।',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (this.props.onReset) {
      this.props.onReset();
    } else {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[320px] w-full flex-col items-center justify-center rounded-2xl border border-[#DFD8C8] bg-white p-6 text-center shadow-sm sm:p-10 my-4">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#FEF2F2] text-[#991B1B]">
            <AlertTriangle className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-[#1C1917] sm:text-2xl">
            {this.props.fallbackTitle || 'একটি অপ্রত্যাশিত সমস্যা হয়েছে'}
          </h2>
          <p className="mt-2 max-w-md text-sm text-[#57534E]">
            অ্যাপ্লিকেশনটি সচল রাখতে আমরা সমস্যাটি নিয়ন্ত্রণ করেছি। নিচের বাটনে ক্লিক করে আবার চেষ্টা করুন।
          </p>
          {this.state.errorMessage && (
            <p className="mt-3 rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] px-3.5 py-1.5 font-mono text-xs text-[#78716C] max-w-md truncate">
              {this.state.errorMessage}
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#114B36] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0C3828] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>আবার চেষ্টা করুন</span>
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                window.location.href = '/';
              }}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#D6D0C4] bg-white px-5 py-2.5 text-sm font-medium text-[#292524] transition-colors hover:bg-[#F3EFE6]"
            >
              মূল পাতায় যান
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
