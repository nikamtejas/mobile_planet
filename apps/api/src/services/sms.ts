import { env } from '../config/env';

/** Swap-in point for MSG91 / Twilio later — all senders implement this. */
export interface SmsSender {
  sendOtp(mobile: string, code: string): Promise<void>;
  sendMessage(mobile: string, message: string): Promise<void>;
}

/** Dev stub: prints messages to the server log so flows work without a gateway. */
class ConsoleSmsSender implements SmsSender {
  async sendOtp(mobile: string, code: string): Promise<void> {
    console.log(`[SMS:console] OTP for ${mobile}: ${code}`);
  }
  async sendMessage(mobile: string, message: string): Promise<void> {
    console.log(`[SMS:console] to ${mobile}: ${message}`);
  }
}

/** Placeholder for real providers until credentials/integration are added. */
class UnimplementedSmsSender implements SmsSender {
  constructor(private readonly provider: string) {}
  async sendOtp(): Promise<void> {
    throw new Error(
      `SMS provider "${this.provider}" is not implemented yet. Use SMS_PROVIDER=console in dev.`,
    );
  }
  async sendMessage(): Promise<void> {
    throw new Error(`SMS provider "${this.provider}" is not implemented yet.`);
  }
}

let cached: SmsSender | undefined;

/** Returns the SMS sender selected by SMS_PROVIDER (memoized). */
export function getSmsSender(): SmsSender {
  if (cached) return cached;
  switch (env.SMS_PROVIDER) {
    case 'msg91':
    case 'twilio':
      cached = new UnimplementedSmsSender(env.SMS_PROVIDER);
      break;
    case 'console':
    default:
      cached = new ConsoleSmsSender();
  }
  return cached;
}
