import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

// SMS_PROVIDER=console  -> only logs the message (development)
// SMS_PROVIDER=twilio   -> real SMS through Twilio's REST API
export async function sendSms(phone, message) {
  if (env.SMS_PROVIDER === 'console') {
    logger.info({ phone, message }, 'SMS (console provider - not actually sent)');
    return;
  }
  if (env.SMS_PROVIDER === 'twilio') {
    const auth = Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64');
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: phone, From: env.TWILIO_FROM, Body: message }),
    });
    if (!res.ok) throw new Error(`Twilio error ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return;
  }
  throw new Error(`Unknown SMS_PROVIDER "${env.SMS_PROVIDER}". Use "console" or "twilio" (see src/utils/sms.js)`);
}
