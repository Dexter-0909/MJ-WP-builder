import {StringDecoder} from 'node:string_decoder';

/** Read a secret from a terminal without echoing it to the screen. */
export function promptSecret(prompt, input = process.stdin, output = process.stderr) {
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    return Promise.reject(new Error('A terminal is required for hidden password input. Run this command in a terminal; do not put the password in chat or a shared command log.'));
  }

  return new Promise((resolve, reject) => {
    const decoder = new StringDecoder('utf8');
    const wasRaw = Boolean(input.isRaw);
    let secret = '';
    let escapeSequence = 0;
    let settled = false;

    const cleanup = () => {
      if (settled) return;
      settled = true;
      input.off('data', onData);
      input.off('end', onEnd);
      try { input.setRawMode(wasRaw); } catch { /* Keep the original prompt result. */ }
      input.pause();
    };

    const finish = () => {
      output.write('\n');
      cleanup();
      if (secret.length === 0) reject(new Error('The mailbox password cannot be empty.'));
      else resolve(secret);
    };

    const cancel = () => {
      output.write('\n');
      cleanup();
      reject(new Error('Password entry cancelled.'));
    };

    const onData = chunk => {
      for (const character of decoder.write(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))) {
        if (character === '\u0003') return cancel();
        if (character === '\r' || character === '\n') return finish();
        if (escapeSequence === 2) {
          if (/[\x40-\x7e]/u.test(character)) escapeSequence = 0;
          continue;
        }
        if (escapeSequence === 1) {
          escapeSequence = character === '[' ? 2 : 0;
          continue;
        }
        if (character === '\u001b') {
          escapeSequence = 1;
          continue;
        }
        if (character === '\u007f' || character === '\b') {
          secret = Array.from(secret).slice(0, -1).join('');
          continue;
        }
        if (character >= ' ' && character !== '\u007f') secret += character;
      }
    };

    const onEnd = () => {
      cleanup();
      reject(new Error('Terminal input ended before the mailbox password was entered.'));
    };

    output.write(prompt);
    input.on('data', onData);
    input.once('end', onEnd);
    try {
      input.setRawMode(true);
      input.resume();
    } catch (error) {
      cleanup();
      reject(new Error(`Could not enable hidden terminal input: ${error.message}`, {cause: error}));
    }
  });
}
