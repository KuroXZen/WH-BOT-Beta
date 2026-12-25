import { loadCommands } from '../lib/functions.js';
import config from '../config.js';
import { logger } from '../lib/logger.js';
import { getGroupParticipants, isOwner } from '../lib/permissions.js';
import { getSenderJid, isGroupJid, getQuotedMessage } from '../lib/serialize.js';
import { getGlobalSettings } from '../lib/database.js';

const cooldowns = new Map();
let commandMap;

export async function dispatchCommand(sock, msg, body) {
  const prefix = await getPrefix();
  const matchedPrefix = [prefix, '.', '!', '/']
    .filter((candidate, index, list) => list.indexOf(candidate) === index)
    .sort((left, right) => right.length - left.length)
    .find((candidate) => body?.startsWith(candidate));
  if (!matchedPrefix) return;
  const [name = '', ...args] = body.slice(matchedPrefix.length).trim().split(/\s+/);
  if (!name) return;

  try {
    commandMap ??= await loadCommands();
    const command = commandMap.get(name.toLowerCase());
    if (!command) return;

    const jid = msg.key.remoteJid;
    const sender = getSenderJid(msg);
    const group = isGroupJid(jid);
    const isOwnerUser = await isOwner(sock, msg);
    const participants = group ? await getGroupParticipants(sock, jid) : [];
    const senderParticipant = participants.find((entry) => entry.id === sender);
    const botJid = sock.user?.id?.split(':')[0];
    const botParticipant = botJid && participants.find((entry) =>
      entry.id === botJid || entry.id.split(':')[0] === botJid.split('@')[0]
    );
    const senderAdmin = Boolean(senderParticipant?.admin);
    const botAdmin = Boolean(botParticipant?.admin);

    if (config.mode === 'private' && !isOwnerUser) return;
    if (command.ownerOnly && !isOwnerUser) {
      await sock.sendMessage(jid, { text: '⛔ This command is reserved for the bot owner.' }, { quoted: msg });
      return;
    }
    if (command.groupOnly && !group) {
      await sock.sendMessage(jid, { text: 'ℹ️ Use this command in a group chat.' }, { quoted: msg });
      return;
    }
    if (command.groupAdmin && (!group || !senderAdmin)) {
      await sock.sendMessage(jid, { text: '⛔ Only group admins can use this command.' }, { quoted: msg });
      return;
    }
    if (command.botAdmin && !botAdmin) {
      await sock.sendMessage(jid, { text: '⚠️ I need to be a group admin to do that.' }, { quoted: msg });
      return;
    }

    const key = `${sender}:${command.name}`;
    const lastUsed = cooldowns.get(key) || 0;
    const remaining = command.cooldownMs - (Date.now() - lastUsed);
    if (remaining > 0) {
      await sock.sendMessage(jid, { text: `⏳ Please wait ${Math.ceil(remaining / 1000)}s before using that again.` }, { quoted: msg });
      return;
    }
    cooldowns.set(key, Date.now());

    const reply = (text, options = {}) => sock.sendMessage(jid, { text, ...options }, { quoted: msg });
    await command.execute({
      sock,
      msg,
      args,
      body,
      reply,
      meta: {
        jid,
        sender,
        isGroup: group,
        isOwner: isOwnerUser,
        isAdmin: senderAdmin || isOwnerUser,
        botAdmin,
        prefix: matchedPrefix,
        participants,
        quoted: getQuotedMessage(msg),
        commands: [...new Set([...commandMap.values()])].filter((item) => !item.hidden)
      }
    });
  } catch (error) {
    logger.error({ err: error }, 'Command failed');
    await sock.sendMessage(msg.key.remoteJid, {
      text: '❌ The command could not be completed. Please try again later.'
    }, { quoted: msg });
  }
}

async function getPrefix() {
  return (await getGlobalSettings()).prefix || config.prefix;
}
