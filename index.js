// ===== CRYPTO FIX FOR RENDER =====
const { webcrypto } = require('crypto')
global.crypto = webcrypto
// ==================================

const fs = require('fs')
const express = require('express')
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys')
const pino = require('pino')
const qrcode = require('qrcode-terminal')

// ===== DUMMY WEB SERVER FOR RENDER =====
const app = express()
const PORT = process.env.PORT || 3000
app.get('/', (req, res) => res.send('VOID MD v3.0 - Check logs for QR/Pair Code ⚫'))
app.listen(PORT, () => console.log(`[SERVER] Web server running on ${PORT}`))
// ======================================

async function startBot() {
    console.log('[BOT] Starting VOID MD v3.0 on Render...')
    const { state, saveCreds } = await useMultiFileAuthState('./session')
    
    const sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'info' }),
        browser: ['Chrome (Linux)', '', ''], // Fakes real browser to avoid 405
        printQRInTerminal: false, // We handle it manually
        syncFullHistory: false
    })

    // ===== PAIR CODE LOGIC =====
    if (!sock.authState.creds.registered) {
        const phoneNumber = '254112843071' // Change to your number
        console.log('[BOT] Waiting 5s then requesting pair code...')
        setTimeout(async () => {
            try {
                const code = await sock.requestPairingCode(phoneNumber)
                console.log('\n⚫════════════════ PAIR CODE ════════════════⚫')
                console.log(`║  CODE: ${code}  ║`)
                console.log('⚫════════════════════════════════════════════⚫')
                console.log('WhatsApp → Linked Devices → Link with phone number')
                console.log(`Enter phone: ${phoneNumber} then code: ${code}\n`)
            } catch (e) {
                console.log('[BOT] Pair code failed:', e.message)
                console.log('[BOT] Falling back to QR code only')
            }
        }, 5000)
    }
    // ===========================

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update

        // ===== QR CODE IN RENDER LOGS =====
        if (qr) {
            console.log('\n⚫════════════ SCAN THIS QR IN RENDER LOGS ════════════⚫')
            qrcode.generate(qr, { small: true })
            console.log('⚫════════════════════════════════════════════════════⚫\n')
            console.log('Open WhatsApp → Linked Devices → Link a device → Scan QR above')
        }
        // ==================================

        if (connection === 'close') {
            const code = lastDisconnect?.error?.output?.statusCode
            console.log(`[BOT] Connection closed. Status: ${code}`)
            if (code !== DisconnectReason.loggedOut) {
                console.log('[BOT] Reconnecting...')
                startBot()
            } else {
                console.log('[BOT] Logged out. Delete session folder on Render and redeploy to get new QR.')
            }
        }
        
        if (connection === 'open') {
            console.log('\n✅ VOID MD v3.0 CONNECTED ON RENDER ✅\n')
            console.log('Bot is now online 24/7. Session saved to Render disk.')
        }
    })

    sock.ev.on('creds.update', saveCreds)

    // Your commands here
    sock.ev.on('messages.upsert', async ({ messages }) => {
        const m = messages[0]
        if (!m.message || m.key.fromMe) return
        const body = m.message.conversation || m.message.extendedTextMessage?.text || ''
        if (body === '.ping') {
            await sock.sendMessage(m.key.remoteJid, { text: 'Pong from Render ⚫' }, { quoted: m })
        }
    })
}

startBot()
