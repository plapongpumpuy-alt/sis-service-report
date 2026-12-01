import { NextResponse } from 'next/server';
import { GOOGLE_SCRIPT_URL } from '@/lib/config';

export const revalidate = 0; // Disable caching

export async function GET() {
  try {
    const response = await fetch(`${GOOGLE_SCRIPT_URL}?action=history`, {
      method: 'GET',
      headers: {
        'Cache-Control': 'no-cache'
      }
    });

    const responseText = await response.text();
    let result;
    try {
      result = JSON.parse(responseText);
    } catch (e) {
      console.error('Google returned non-JSON response on GET History:', responseText);
      throw new Error(`Google Web App returned HTML instead of JSON.`);
    }

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('API History Route Error:', error);
    return NextResponse.json({ status: 'error', message: error.message || 'Failed to fetch history' }, { status: 500 });
  }
}
