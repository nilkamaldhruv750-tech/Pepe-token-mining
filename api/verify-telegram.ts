declare const process: {
  env: {
    TELEGRAM_BOT_TOKEN?: string;
  };
};
interface ChannelCheckInput {
  id: string;
  chat_id?: string;
  url?: string;
  title?: string;
}

function normalizeChatId(channel: ChannelCheckInput): string {
  const raw = (channel.chat_id || '').trim();

  if (raw) {
    if (
      raw.startsWith('@') ||
      raw.startsWith('-100') ||
      /^-?\d+$/.test(raw)
    ) {
      return raw;
    }

    return `@${raw.replace(/^https?:\/\/t\.me\//i, '').split('/')[0]}`;
  }

  const url = (channel.url || '').trim();
  const match = url.match(/t\.me\/([A-Za-z0-9_]+)/i);

  if (match && match[1] && !match[1].startsWith('+')) {
    return `@${match[1]}`;
  }

  return '';
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      ok: false,
      message: 'Method not allowed'
    });
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN;

  if (!botToken) {
    return res.status(200).json({
      ok: false,
      error: 'BOT_TOKEN_MISSING',
      message: 'TELEGRAM_BOT_TOKEN is not set in Vercel Environment Variables.'
    });
  }

  try {
    const body =
      typeof req.body === 'string'
        ? JSON.parse(req.body)
        : req.body || {};

    const telegramId = String(body.telegram_id || '').trim();

    const channels: ChannelCheckInput[] =
      Array.isArray(body.channels) ? body.channels : [];

    if (!telegramId || !/^\d+$/.test(telegramId)) {
      return res.status(200).json({
        ok: false,
        error: 'INVALID_TELEGRAM_USER',
        message: 'Open this Mini App inside Telegram to verify channel membership.'
      });
    }

    if (channels.length === 0) {
      return res.status(200).json({
        ok: true,
        allJoined: true,
        results: []
      });
    }

    const results = await Promise.all(
      channels.map(async (ch) => {
        const chatId = normalizeChatId(ch);

        if (!chatId) {
          return {
            id: ch.id,
            title: ch.title || 'Channel',
            joined: false,
            error: 'Invalid chat_id configured in admin panel'
          };
        }

        const apiUrl =
          `https://api.telegram.org/bot${botToken}/getChatMember?chat_id=${encodeURIComponent(
            chatId
          )}&user_id=${encodeURIComponent(telegramId)}`;

        const tgRes = await fetch(apiUrl);
        const tgData = await tgRes.json();

        if (!tgData.ok) {
          return {
            id: ch.id,
            title: ch.title || chatId,
            joined: false,
            error:
              tgData.description ||
              'Make sure bot is admin in this channel'
          };
        }

        const status = tgData.result?.status;

        const isMember =
          status === 'member' ||
          status === 'administrator' ||
          status === 'creator' ||
          (
            status === 'restricted' &&
            tgData.result?.is_member === true
          );

        return {
          id: ch.id,
          title: ch.title || chatId,
          joined: Boolean(isMember),
          status
        };
      })
    );

    const allJoined = results.every((r) => r.joined);

    return res.status(200).json({
      ok: true,
      allJoined,
      results
    });

  } catch (err: any) {
    return res.status(500).json({
      ok: false,
      error: 'SERVER_ERROR',
      message: err?.message || 'Verification failed'
    });
  }
}
