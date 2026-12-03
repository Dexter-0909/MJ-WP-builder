import {argValue} from './maintenance.mjs';
import {emailRouteAddresses, onboardHostingerMail} from './hostinger-mail.mjs';
import {configureInquiryRecipient, configureSmtp, emailSetupSmtpArgs, testSmtp} from './smtp.mjs';
import {promptSecret} from './secret-prompt.mjs';

export function printEmailSetupGuide(project, logger) {
  const domain = project.domain || 'your-domain.com';
  logger('\n📧 企业邮箱与询盘设置（Hostinger）');
  logger(`  请确认官网公开的企业邮箱（例如 inquiry@${domain}），以及统一收询盘的私人邮箱。`);
  logger('  Harness 会先核对 Hostinger 邮箱订单和现有邮箱，优先复用。缺少已激活订单时，再引导领取权益或绑定域名。');
  logger('  仅注册 Hostinger 账号不会自动获得免费邮箱；套餐、试用期限和续费逐订单确认。');
  logger('  网站表单 → 询盘入库 → Hostinger 发信 → 指定私人邮箱。');
  logger('  客户直接来信 → 官网企业邮箱 → Hostinger 自动转发 → 同一私人邮箱。');
  logger(`  node MJ-WP-builder.mjs --project . email-setup --mailbox inquiry@${domain} --notify-to <your@gmail.com>${project.sourceProfile === 'starter' ? '' : ' --form-id <id>'}`);
  logger('  需要新邮箱且已有名额时加 --create-mailbox；密码会自动生成、私下保存并接入网站。');
  logger('  已有邮箱优先复用已保存的凭据，确实缺少时才隐藏输入企业邮箱密码；不要提供 Hostinger 登录密码。');
  logger('  转发设置后，请在私人邮箱打开 Hostinger 验证邮件并点击确认（也检查垃圾邮件）。');
  logger('  确认后，用相同地址加 --check 只读检查转发状态，不重新发测试信或确认邮件。');
  logger('  Agent 核对权威 DNS 并提供缺失记录表；此命令不会修改 DNS。');
  logger('  Agent 核对官网联系方式与邮件链接使用这个企业邮箱，并逐个检查网站的询盘表单。');
  logger('  最后分别验证网站表单通知、外部邮件发往企业邮箱后的转发，均须确认私人收件箱实际收到。');
  logger('  额度不足时核对 Hostinger 付费升级；不会自动购买。');
}

function printMailStatus(result, logger) {
  if (result.state === 'order-required') {
    logger(`  待处理：${result.domain} 没有匹配的已激活 Hostinger Mail 订单。`);
    logger('  请到 hPanel → Emails 核对主机附带权益，完成领取/域名绑定后继续；不要重复购买。');
    return;
  }
  const limits = result.plan?.mailbox ?? {};
  const rate = value => {
    const match = typeof value === 'string' && value.match(/^(\d+)\/(\d+)$/);
    return match ? `${match[1]} 封 / 滚动 ${Number(match[2]) / 3600} 小时` : '待核对';
  };
  logger(`  Hostinger 套餐：${result.plan?.title || result.order.plan?.title || '以 hPanel 为准'}；有效期：${result.order.expires_at || '需在 hPanel 核对'}。`);
  logger(`  每邮箱限制：发送 ${rate(limits.rate_limit_outbound)}；接收 ${rate(limits.rate_limit_inbound)}；空间 ${limits.storage_quota ?? '待核对'} MB；转发目标 ${limits.forwarder_quota ?? '待核对'} 个。`);
  logger('  转发目标个数不代表每日转发封数；试用到期和付费升级需由用户决定。');
  if (result.state === 'mailbox-required') {
    logger(`  待处理：未找到 ${result.mailbox || `${result.localPart}@${result.domain}`}；已有名额并获准新建时加 --create-mailbox。`);
    return;
  }
  if (result.state === 'mailbox-inactive') {
    logger('  待处理：尚未确认企业邮箱收发功能均已启用，请在 hPanel 检查邮箱状态。');
    return;
  }
  if (result.forwarding === 'active') logger(`  企业邮箱转发已激活 → ${result.notifyTo}；还需验证外部来信的实际收件。`);
  else if (result.forwarding === 'confirmation-required') logger(`  等待确认：请在 ${result.notifyTo} 打开 Hostinger 验证邮件并点击确认，也检查垃圾邮件。`);
  else if (result.forwarding === 'inactive') logger('  待处理：目标地址已确认，但转发尚未激活，请检查 hPanel。');
  else if (result.forwarding === 'unknown') logger('  待处理：Hostinger 未返回完整的确认/激活状态，请检查 hPanel。');
  else logger('  待处理：尚未找到指向指定私人邮箱的转发规则。');
  if (result.forwarder && typeof result.forwarder.is_keep_copy_enabled === 'boolean') logger(`  企业邮箱${result.forwarder.is_keep_copy_enabled ? '保留' : '不保留'}转发副本；${result.forwarder.is_keep_copy_enabled ? '注意邮箱存储用量。' : '沿用已有选择。'}`);
  else if (result.forwarder) logger('  转发副本设置待核对。');
  if (result.otherForwarders) logger(`  请审阅已有的另外 ${result.otherForwarders} 条转发规则；本次保留其设置。`);
}

/** Both routes share notifyTo. Hostinger setup and business inbox acceptance remain separate. */
export async function setupEmailRoute(site, args, logger = console.log, {
  client, requestSecret = promptSecret,
  configureTransport = configureSmtp, configureRecipient = configureInquiryRecipient, sendTest = testSmtp,
} = {}) {
  const {mailbox, notifyTo} = emailRouteAddresses(args);
  const smtpArgs = emailSetupSmtpArgs(args, mailbox, site.project.title);
  const checkOnly = args.includes('--check');
  const formId = argValue(args, '--form-id');
  if (!checkOnly && !formId && site.project.sourceProfile !== 'starter') throw new Error('email-setup requires --form-id on custom or existing sites so it only changes the intended RFQ form');
  if (formId && !/^[1-9]\d*$/.test(formId)) throw new Error('--form-id must be a positive integer');
  const onboarding = await onboardHostingerMail(site.root, args, {client, logger});
  printMailStatus(onboarding, logger);
  const report = {
    provider: 'hostinger', mailbox, notifyTo, state: onboarding.state,
    forwarding: onboarding.forwarding ?? 'not-configured',
    keepCopy: onboarding.forwarder?.is_keep_copy_enabled ?? null,
    website: checkOnly ? 'not-checked' : 'not-configured',
    inboxAcceptance: {formNotification: 'not-tested', externalMailForwarding: 'not-tested'},
  };
  if (onboarding.state !== 'mailbox-ready') return {...report, pass: false};
  if (checkOnly) return {...report, pass: onboarding.forwarding === 'active'};

  const secret = async () => {
    if (onboarding.password) return onboarding.password;
    try {
      const user = site.ssh.wp(['config', 'get', 'FLUENTMAIL_SMTP_USERNAME'], {operation: 'read'}).trim();
      if (user.toLowerCase() === mailbox) {
        const settings = JSON.parse(site.ssh.wp(['option', 'get', 'fluentmail-settings', '--format=json'], {operation: 'read'}));
        const matching = Object.values(settings?.connections ?? {}).some(connection => {
          const saved = connection?.provider_settings;
          return saved?.provider === 'smtp' && saved.host === 'smtp.hostinger.com' && saved.sender_email?.toLowerCase() === mailbox && saved.key_store === 'wp_config';
        });
        if (matching) {
          const password = site.ssh.wp(['config', 'get', 'FLUENTMAIL_SMTP_PASSWORD'], {operation: 'read'}).trim();
          if (password) return password;
        }
      }
    } catch { /* Missing reusable credentials fall back to a hidden prompt. */ }
    return requestSecret('Hostinger 企业邮箱密码（输入隐藏，不是 Hostinger 登录密码）：');
  };
  let recipient;
  try {
    await configureTransport(site, smtpArgs, logger, secret);
    recipient = await configureRecipient(site, args.map((arg, index) => args[index - 1] === '--notify-to' ? notifyTo : arg), logger);
    await sendTest(site, ['--to', notifyTo, '--subject', `Business email test — ${site.project.title}`], logger);
  } catch (error) {
    throw new Error(`Hostinger mailbox/forwarder settings are retained, but website email setup did not finish: ${error.message}. Use --check to read the forwarding state before retrying.`, {cause: error});
  }
  logger(`  网站询盘通知已配置：表单 #${recipient.formId} → ${notifyTo}；独立测试信已提交发送。`);
  if (onboarding.forwarding === 'confirmation-required') logger('  下一步：在私人邮箱点击 Hostinger 转发验证链接，再用同样的命令加 --check 回读状态。');
  logger('  验收：确认独立测试信；提交一条测试询盘并确认通知；从外部邮箱发到企业邮箱并确认转发。正常收件与垃圾邮件分别记录。');
  logger('  设置结果不代表两条询盘收件链路已验收。');
  return {...report, website: 'configured', formId: recipient.formId, directTest: 'submitted', pass: onboarding.forwarding === 'active'};
}
