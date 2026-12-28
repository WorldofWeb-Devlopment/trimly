import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, MessageCircle } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { ENV, getShareableBookingUrl } from '../../lib/config';
import type { Salon } from '../../types/trimly';

interface ShareTabProps {
  salon: Salon;
}

export function ShareTab({ salon }: ShareTabProps) {
  const bookingUrl = getShareableBookingUrl(salon.slug);
  const [qrPng, setQrPng] = useState<string>('');
  const [qrSvg, setQrSvg] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    if (!bookingUrl) return;

    Promise.all([
      QRCode.toDataURL(bookingUrl, {
        width: 720,
        margin: 2,
        color: { dark: '#192D32', light: '#FFFFFF' },
        errorCorrectionLevel: 'H',
      }),
      QRCode.toString(bookingUrl, {
        type: 'svg',
        margin: 2,
        color: { dark: '#192D32', light: '#FFFFFF' },
        errorCorrectionLevel: 'H',
      }),
    ])
      .then(([png, svg]) => {
        if (!active) return;
        setQrPng(png);
        setQrSvg(svg);
      })
      .catch(() => {
        // Ignore QR generation errors if URL is empty
      });

    return () => {
      active = false;
    };
  }, [bookingUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(bookingUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const downloadPng = () => {
    if (!qrPng) return;
    const link = document.createElement('a');
    link.href = qrPng;
    link.download = `${salon.slug}-booking-qr.png`;
    link.click();
  };

  const downloadSvg = () => {
    if (!qrSvg) return;
    const blob = new Blob([qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${salon.slug}-booking-qr.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
    `Book your next cut at ${salon.name}: ${bookingUrl}`,
  )}`;

  return (
    <div className="space-y-5 animate-trimly-enter">
      <div className="border-b border-[#A7CBD0] pb-4">
        <h2 className="font-display text-2xl font-bold text-[#192D32]">Share &amp; QR Code</h2>
        <p className="mt-0.5 text-[13px] text-[#466168]">
          Distribute your direct booking link on WhatsApp or print the counter QR code.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <Card className="space-y-5 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-lg font-bold text-[#192D32]">Public Booking Link</h3>
              {salon.salon_code && (
                <span className="rounded-md border border-[#A7CBD0] bg-[#D5EDF0] px-2 py-0.5 text-[11px] font-mono font-semibold text-[#192D32]">
                  {salon.salon_code}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[13px] text-[#466168]">
              Share this link on WhatsApp, Instagram bio, or your Google Business profile.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <div className="flex min-h-[46px] flex-1 items-center overflow-x-auto rounded-xl border border-[#A7CBD0] bg-[#D5EDF0]/50 px-3.5 text-[13px] font-mono font-medium text-[#192D32]">
              {bookingUrl}
            </div>
            <Button variant="primary" onClick={handleCopy}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copied' : 'Copy link'}
            </Button>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <a
              href={bookingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#A7CBD0] bg-white px-4 text-sm font-semibold text-[#192D32] hover:border-[#202D48] hover:bg-[#B8DDE1]/40 transition-colors"
            >
              <ExternalLink className="h-4 w-4" />
              Open booking page
            </a>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#202D48] bg-[#202D48] px-4 text-sm font-semibold text-white hover:bg-[#2A3B5E] transition-colors"
            >
              <MessageCircle className="h-4 w-4 text-[#F5FA16]" />
              Share via WhatsApp
            </a>
          </div>

          {!ENV.publicBaseUrl && (
            <div className="rounded-xl border border-[#A7CBD0] bg-[#D5EDF0]/60 p-3.5 text-[12px] text-[#192D32]">
              Tip: Set <code className="font-semibold">VITE_PUBLIC_BOOKING_URL</code> in your production environment so
              printed counter QR codes always point to your live domain.
            </div>
          )}
        </Card>

        <Card padded={false} className="overflow-hidden border-[#202D48] lg:col-span-5">
          <div className="bg-[#202D48] px-5 py-4 text-white">
            <h3 className="font-display text-lg font-bold">Counter QR Code</h3>
            <p className="mt-0.5 text-[12px] text-[#D5EDF0]">
              High-contrast print card for your front desk.
            </p>
          </div>

          <div className="p-5 space-y-5">
            <div className="flex flex-col items-center rounded-xl border border-[#202D48] bg-white p-6 text-center">
              {qrPng ? (
                <img
                  src={qrPng}
                  alt={`QR code for booking at ${salon.name}`}
                  className="h-52 w-52 rounded-lg"
                />
              ) : (
                <div className="h-52 w-52 animate-pulse rounded-lg bg-[#D5EDF0]" />
              )}
              <div className="mt-3 font-display text-sm font-bold tracking-[0.1em] text-[#202D48] uppercase">
                {salon.name}
              </div>
              <div className="text-[11px] font-medium text-[#466168]">
                Scan to book your appointment
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Button variant="primary" onClick={downloadPng} disabled={!qrPng}>
                <Download className="h-4 w-4" />
                PNG
              </Button>
              <Button variant="secondary" onClick={downloadSvg} disabled={!qrSvg}>
                <Download className="h-4 w-4" />
                SVG
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
