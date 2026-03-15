#!/usr/bin/env node

import dotenv from 'dotenv';
import WebSocket from 'ws';
import readline from 'readline';
import chalk from 'chalk';
import { fileURLToPath } from 'node:url';

/**
 * HA Terminal Assistant – CLI entry point.
 *
 * Connects to Home Assistant via WebSocket, authenticates using a
 * long‑lived access token, and allows sending Assist intents either
 * interactively or as a one‑off command.
 *
 * Environment variables:
 * - HATOKEN:   Long‑lived access token for Home Assistant (required).
 * - HAURL:     Host and port of the Home Assistant server, e.g. 192.168.1.10:8123
 *              May optionally include a ws:// or wss:// prefix; the prefix is
 *              stripped and the protocol is determined by HASECURE instead.
 * - HASECURE:  Set to "1" or "true" to connect over wss:// (TLS). Default: ws://.
 * - SPINNER:   Set to "0" to disable the progress spinner.
 *
 * This file uses plain WebSocket messages compatible with the Assist pipeline.
 */

// Load environment variables from default .env using dotenv only
dotenv.config();

/** Global state */
let messageIdCounter = 1;
let conversationId = null;
let pendingResolve = null;
let spinner = null; // spinner controller
const spinnerEnabled = String(process.env.SPINNER ?? '1') !== '0';

/**
 * Generate a monotonically increasing message id used in WS requests.
 * @returns {number} Unique message id
 */
export function generateMessageId() {
    const messageId = messageIdCounter;
    messageIdCounter += 1;
    return messageId;
}

/**
 * Log an informational line in cyan.
 * @param {string} message
 */
export function logInfo(message) {
    console.log(chalk.cyan(message));
}

/**
 * Log a bot (Home Assistant) response line in green.
 * @param {string} message
 */
export function logBot(message) {
    console.log(chalk.greenBright(`🏠︎: ${message}`));
}

/**
 * Render the user prompt indicator.
 */
export function logUserPrompt() {
    process.stdout.write(chalk.yellowBright('👩‍💻: '));
}

/**
 * Log an error line in red.
 * @param {string} message
 */
export function logError(message) {
    console.error(chalk.redBright(`💀 Error: ${message}`));
}

/**
 * Cleanly stop spinner, close the socket, and exit the process.
 * @param {WebSocket} ws
 */
export function exitHandler(ws) {
    if (spinner && spinner.isActive()) {
        spinner.stop();
    }
    console.log('Exiting...');
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close();
    }
    process.exit(0);
}

/**
 * Create a minimal spinner controller for terminal feedback.
 * @returns {{start: (text?: string)=>void, update: (text?: string)=>void, stop: (successText?: string)=>void, fail: (errorText?: string)=>void, isActive: ()=>boolean}}
 */
export function createSpinner() {
    const frames = ['⠋','⠙','⠹','⠸','⠼','⠴','⠦','⠧','⠇','⠏'];
    let i = 0;
    let timer = null;
    let label = '';
    let active = false;

    function render() {
        const frame = frames[i = (i + 1) % frames.length];
        const line = chalk.cyan(`${frame} ${label}`);
        // Use carriage return so we overwrite the same line; pad to clear leftovers
        const width = process.stdout.columns || 80;
        const padded = line.padEnd(width - 1, ' ');
        process.stdout.write(`\r${padded}`);
    }

    return {
        start(text) {
            if (!spinnerEnabled) return;
            label = text || '';
            if (active) return;
            active = true;
            // Ensure we are at a new line
            process.stdout.write('\n');
            timer = setInterval(render, 80);
        },
        update(text) {
            if (!spinnerEnabled) return;
            label = text || label;
        },
        stop(successText) {
            if (!spinnerEnabled) return;
            if (!active) return;
            clearInterval(timer);
            timer = null;
            active = false;
            // Clear spinner line and print success
            const width = process.stdout.columns || 80;
            process.stdout.write(`\r${' '.repeat(width - 1)}\r`);
            if (successText) console.log(chalk.greenBright(`✔ ${successText}`));
        },
        fail(errorText) {
            if (!spinnerEnabled) return;
            if (!active) return;
            clearInterval(timer);
            timer = null;
            active = false;
            const width = process.stdout.columns || 80;
            process.stdout.write(`\r${' '.repeat(width - 1)}\r`);
            if (errorText) console.error(chalk.redBright(`✖ ${errorText}`));
        },
        isActive() { return active; }
    };
}

// instantiate spinner controller lazily for module consumers
spinner = createSpinner();

/**
 * Send the auth message to the Home Assistant WebSocket.
 * @param {WebSocket} ws
 */
export function authenticate(ws) {
    const authMessage = {
        type: 'auth',
        access_token: process.env.HATOKEN
    };
    ws.send(JSON.stringify(authMessage));
}

/**
 * Send an Assist pipeline run request for a given text. Resolves
 * when the pipeline reached the intent end event.
 * @param {WebSocket} ws
 * @param {string} text
 * @returns {Promise<void>}
 */
export async function sendAssistIntent(ws, text) {
    return new Promise(resolve => {
        pendingResolve = resolve;

        const pipelineMessage = {
            id: generateMessageId(),
            type: 'assist_pipeline/run',
            start_stage: 'intent',
            end_stage: 'intent',
            input: { text },
            conversation_id: conversationId
        };

        ws.send(JSON.stringify(pipelineMessage));
    });
}

/**
 * Central WebSocket message dispatcher.
 * Handles auth handshake, intent responses, and error conditions.
 * @param {WebSocket} ws
 * @param {Buffer|string} rawMessage
 */
export function onMessage(ws, rawMessage) {
    let messageData;

    try {
        messageData = JSON.parse(rawMessage.toString());
    } catch (e) {
        logError(`Failed to parse message: ${e.message}`);
        return;
    }

    if (messageData.type === 'auth_required') {
        // Show connect spinner once server requests auth
        if (spinnerEnabled && spinner && !spinner.isActive()) {
            spinner.start('Connecting to Home Assistant…');
        }
        authenticate(ws);
    } else if (messageData.type === 'auth_ok') {
        if (spinner && spinner.isActive()) spinner.stop('Connected');
        logInfo('Connection established. Talk to me! (type "exit" to close)');

        const cliInput = process.argv.slice(2).join(' ').trim();
        if (cliInput) {
            if (spinner && !spinner.isActive()) spinner.start('Working…');
            sendAssistIntent(ws, cliInput)
                .then(() => exitHandler(ws))
                .catch(err => {
                    logError(err.message || String(err));
                    exitHandler(ws);
                });
        } else {
            startInteractiveMode(ws);
        }
    } else if (
        messageData.type === 'event' &&
        messageData.event?.type === 'intent-end'
    ) {
        // Use optional chaining throughout to avoid crashes on unexpected shapes.
        const intentOutput = messageData.event?.data?.intent_output;
        const speechText = intentOutput?.response?.speech?.plain?.speech;
        const newConversationId = intentOutput?.conversation_id;

        if (!speechText) {
            if (spinner && spinner.isActive()) spinner.fail('Error');
            logError('Received unexpected intent-end response (no speech text).');
            if (pendingResolve) {
                pendingResolve();
                pendingResolve = null;
            }
            return;
        }

        if (newConversationId) conversationId = newConversationId;

        if (spinner && spinner.isActive()) spinner.stop('Done');
        logBot(speechText);

        if (pendingResolve) {
            pendingResolve();
            pendingResolve = null;
        }
    } else if (messageData.type === 'error') {
        if (spinner && spinner.isActive()) spinner.fail('Error');
        logError(messageData.message || 'Unknown error');
        exitHandler(ws);
    } else if (messageData.type === 'auth_invalid') {
        if (spinner && spinner.isActive()) spinner.fail('Authentication failed');
        logError(messageData.message || 'Authentication failed');
        exitHandler(ws);
    }
}

/**
 * Start interactive mode with a readline prompt.
 * @param {WebSocket} ws
 */
export function startInteractiveMode(ws) {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
        terminal: true
    });

    async function loop() {
        logUserPrompt();
        for await (const line of rl) {
            const intentText = line.trim();
            if (intentText.toLowerCase() === 'exit') {
                rl.close();
                exitHandler(ws);
                return;
            }

            try {
                if (spinner && !spinner.isActive()) spinner.start('Processing request…');
                await sendAssistIntent(ws, intentText);
            } catch (err) {
                logError(err.message || String(err));
                rl.close();
                exitHandler(ws);
                return;
            }

            logUserPrompt();
        }
    }

    loop();
}

/**
 * Parse and normalise the HAURL environment variable.
 * Accepts bare `host:port` or URLs prefixed with ws://, wss://, http://, https://.
 * Returns just the `host:port` portion (protocol is determined separately).
 * @param {string} raw - Raw value from HAURL env var.
 * @returns {string} Normalised `host:port` string.
 * @throws {Error} If the value is not a valid host:port after stripping prefixes.
 */
export function parseHaUrl(raw) {
    // Strip any protocol prefix the user may have included.
    const stripped = raw.replace(/^(wss?|https?):\/\//i, '');

    // Strip any trailing path (e.g. if the user pasted a full URL)
    const hostPort = stripped.split('/')[0];

    // Validate: must be host:port with a numeric port in range 1–65535.
    const match = hostPort.match(/^([^:]+):(\d+)$/);
    if (!match) {
        throw new Error(
            `HAURL "${raw}" is not a valid host:port value. ` +
            'Expected format: 192.168.1.10:8123'
        );
    }
    const port = Number(match[2]);
    if (port < 1 || port > 65535) {
        throw new Error(`HAURL port ${port} is out of range (1–65535).`);
    }

    return hostPort;
}

export function main() {
    const haToken = process.env.HATOKEN;
    const haUrlRaw = process.env.HAURL;
    const haSecure = ['1', 'true'].includes(
        String(process.env.HASECURE ?? '').toLowerCase()
    );

    if (!haToken) {
        logError(
            'HATOKEN is not set. Create a long-lived access token in Home Assistant ' +
            'under your profile → Security → Long-lived access tokens.'
        );
        process.exit(1);
    }

    if (!haUrlRaw) {
        logError('HAURL is not set. Example: HAURL=192.168.1.10:8123');
        process.exit(1);
    }

    let haUrl;
    try {
        haUrl = parseHaUrl(haUrlRaw);
    } catch (err) {
        logError(err.message);
        process.exit(1);
    }

    const protocol = haSecure ? 'wss' : 'ws';

    let ws;
    try {
        ws = new WebSocket(`${protocol}://${haUrl}/api/websocket`);
    } catch (err) {
        logError(`Failed to create WebSocket connection: ${err.message}`);
        process.exit(1);
    }

    ws.on('message', message => onMessage(ws, message));
    ws.on('error', error => {
        logError(error.message || String(error));
    });
    ws.on('close', () => {
        // Silent close; exitHandler handles explicit exits.
    });

    process.on('SIGINT', () => {
        exitHandler(ws);
    });
}

const isDirectRun = process.argv[1] === fileURLToPath(import.meta.url);
if (isDirectRun) {
    main();
}

export default { main, createSpinner, generateMessageId, onMessage, sendAssistIntent, parseHaUrl };
