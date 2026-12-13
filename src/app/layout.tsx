import type { Metadata } from "next";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Stuck candidates",
  description: "Turn the weekly applicant export into each hiring manager's stuck list.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster theme="light" position="bottom-center" richColors={false} />
      </body>
    </html>
  );
}
