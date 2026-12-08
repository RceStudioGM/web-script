import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {title:"SRUPUTT | Receipt Admin",description:"Arsip transaksi internal SRUPUTT"};
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="id"><body>{children}</body></html>; }
