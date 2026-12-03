/** Bounded diagnostics: never persist commands, stdout, stderr or arbitrary causes. */
export function operationError(error) {
  const chain = [];
  for (let current = error; current && chain.length < 4 && !chain.includes(current); current = current.cause) chain.push(current);
  const processError = chain.find(item => item.status != null || item.signal || item.code || item.stderr || item.stdout
    || /^Command failed:|^spawn(?:Sync)? |^SSH transfer/.test(item.message ?? ''));
  const diagnostic = chain.map(item => `${item.code ?? ''}\n${item.message ?? ''}\n${String(item.stderr ?? '').slice(-8192)}`).join('\n');
  const category = /Permission denied|Authentication failed|Too many authentication failures/i.test(diagnostic) ? 'authentication'
    : /host key|HOST IDENTIFICATION/i.test(diagnostic) ? 'host-key'
    : /timed? ?out|ETIMEDOUT/i.test(diagnostic) ? 'timeout'
    : /Connection[^\n]*(?:closed|reset)|Broken pipe|ECONNRESET|EPIPE/i.test(diagnostic) ? 'connection'
    : processError ? 'process' : 'operation';
  const details = {category, outcomeUnknown: chain.some(item => item.outcomeUnknown === true || /Remote write outcome is unknown/.test(item.message ?? ''))};
  if (typeof processError?.code === 'string' && /^[A-Z][A-Z0-9_]{0,40}$/.test(processError.code)) details.code = processError.code;
  if (Number.isInteger(processError?.status)) details.exitStatus = processError.status;
  if (typeof processError?.signal === 'string' && /^SIG[A-Z0-9]{1,16}$/.test(processError.signal)) details.signal = processError.signal;
  details.timedOut = category === 'timeout';
  // execFile errors embed the entire command and potentially credentials in message.
  const unsafeMessage = error?.status != null || error?.signal || error?.code || error?.stderr || error?.stdout
    || /^Command failed:|^spawn(?:Sync)? |^SSH transfer/.test(error?.message ?? '');
  const message = unsafeMessage ? `Remote/process operation failed (${category}); inspect structured diagnostics`
    : String(error?.message ?? 'Operation failed').split('\n')[0]
      .replace(/https?:\/\/[^\s"<>]+/g, '[URL]')
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email]')
      .replace(/\b(password|passwd|token|secret|authorization|api[_-]?key)\s*[:=]\s*\S+/gi, '$1=[redacted]')
      .slice(0, 500);
  return {message, ...details};
}
