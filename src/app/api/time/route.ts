import { NextResponse } from 'next/server';

function formatBangkokDatetime(date: Date): { datetime: string; dateString: string; timeString: string } {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = fmt.formatToParts(date).reduce((acc: Record<string, string>, curr) => {
    acc[curr.type] = curr.value;
    return acc;
  }, {});

  const hour = parts.hour === '24' ? '00' : parts.hour;
  const datetime = `${parts.year}-${parts.month}-${parts.day}T${hour}:${parts.minute}`;
  const dateString = `${parts.year}${parts.month}${parts.day}`;
  const timeString = `${hour}:${parts.minute}`;

  return { datetime, dateString, timeString };
}

export async function GET() {
  let source = 'server_ntp';
  let dateObj: Date = new Date();

  // Try to query external trusted internet time API first
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1500);

    const res = await fetch('https://timeapi.io/api/v1/time/current/zone?timeZone=Asia/Bangkok', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      const isoStr = data.date_time || data.dateTime;
      if (isoStr) {
        dateObj = new Date(isoStr);
        source = 'internet_timeapi';
      }
    }
  } catch {
    // If external internet API is unavailable or times out,
    // fallback to server system time which is synchronized via NTP on Vercel/cloud
    source = 'server_ntp';
    dateObj = new Date();
  }

  const { datetime, dateString, timeString } = formatBangkokDatetime(dateObj);

  return NextResponse.json(
    {
      status: 'success',
      datetime,
      dateString,
      timeString,
      source,
      timezone: 'Asia/Bangkok',
    },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        Pragma: 'no-cache',
        Expires: '0',
      },
    }
  );
}

export const dynamic = 'force-dynamic';
