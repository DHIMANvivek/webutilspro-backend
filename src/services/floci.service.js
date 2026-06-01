const axios = require('axios');
const crypto = require('crypto');

const DEFAULT_ENDPOINT = 'http://127.0.0.1:4566';
const DEFAULT_REGION = 'us-east-1';
const SESSION_TTL_MINUTES = 30;
const MAX_OBJECT_BYTES = 256 * 1024;

class FlociService {
    constructor() {
        this.sessions = new Map();
    }

    get endpoint() {
        return process.env.FLOCI_ENDPOINT_URL || DEFAULT_ENDPOINT;
    }

    get region() {
        return process.env.FLOCI_DEFAULT_REGION || DEFAULT_REGION;
    }

    async getStatus() {
        const startedAt = Date.now();
        const candidates = [
            `${this.endpoint}/_floci/health`,
            `${this.endpoint}/_localstack/health`
        ];

        for (const url of candidates) {
            try {
                const response = await axios.get(url, {
                    timeout: 2500,
                    validateStatus: null
                });

                return {
                    connected: response.status >= 200 && response.status < 500,
                    endpoint: this.endpoint,
                    statusCode: response.status,
                    latencyMs: Date.now() - startedAt,
                    checkedAt: new Date().toISOString(),
                    source: url,
                    health: response.data
                };
            } catch (error) {
                if (url === candidates[candidates.length - 1]) {
                    return {
                        connected: false,
                        endpoint: this.endpoint,
                        latencyMs: Date.now() - startedAt,
                        checkedAt: new Date().toISOString(),
                        error: error.message
                    };
                }
            }
        }
    }

    createSession() {
        const accountId = this.createAccountId();
        const sessionId = `floci_${crypto.randomBytes(6).toString('hex')}`;
        const now = Date.now();
        const expiresAt = new Date(now + SESSION_TTL_MINUTES * 60 * 1000).toISOString();

        const session = {
            sessionId,
            accountId,
            region: this.region,
            endpoint: this.endpoint,
            accessKeyId: accountId,
            secretAccessKey: 'test',
            expiresAt,
            createdAt: new Date(now).toISOString()
        };

        this.sessions.set(sessionId, session);
        return session;
    }

    getSession(sessionId) {
        const session = this.sessions.get(sessionId);
        if (!session) return null;

        if (new Date(session.expiresAt).getTime() < Date.now()) {
            this.sessions.delete(sessionId);
            return null;
        }

        return session;
    }

    async createBucket(sessionId, bucketName) {
        const session = this.requireSession(sessionId);
        const bucket = this.normalizeBucketName(bucketName);

        await axios.put(`${this.endpoint}/${bucket}`, '', {
            timeout: 8000,
            headers: this.buildAwsHeaders(session),
            validateStatus: (status) => status >= 200 && status < 500
        }).then((response) => {
            if (response.status >= 400) {
                throw new Error(`Floci returned HTTP ${response.status} while creating bucket`);
            }
        });

        return {
            bucket,
            location: `s3://${bucket}`,
            endpoint: this.endpoint
        };
    }

    async listBuckets(sessionId) {
        const session = this.requireSession(sessionId);
        const response = await axios.get(`${this.endpoint}/`, {
            timeout: 8000,
            headers: this.buildAwsHeaders(session),
            validateStatus: (status) => status >= 200 && status < 500
        });

        if (response.status >= 400) {
            throw new Error(`Floci returned HTTP ${response.status} while listing buckets`);
        }

        return {
            buckets: this.extractXmlValues(response.data, 'Name').map((name) => ({ name })),
            raw: response.data
        };
    }

    async putObject(sessionId, bucketName, key, body = '') {
        const session = this.requireSession(sessionId);
        const bucket = this.normalizeBucketName(bucketName);
        const objectKey = this.normalizeObjectKey(key);
        const payload = String(body);

        if (Buffer.byteLength(payload, 'utf8') > MAX_OBJECT_BYTES) {
            throw new Error('Object body is too large for the browser lab terminal');
        }

        await axios.put(`${this.endpoint}/${bucket}/${encodeURIComponent(objectKey)}`, payload, {
            timeout: 8000,
            headers: {
                ...this.buildAwsHeaders(session),
                'content-type': 'text/plain; charset=utf-8'
            },
            validateStatus: (status) => status >= 200 && status < 500
        }).then((response) => {
            if (response.status >= 400) {
                throw new Error(`Floci returned HTTP ${response.status} while uploading object`);
            }
        });

        return {
            bucket,
            key: objectKey,
            uri: `s3://${bucket}/${objectKey}`,
            bytes: Buffer.byteLength(payload, 'utf8')
        };
    }

    async listObjects(sessionId, bucketName) {
        const session = this.requireSession(sessionId);
        const bucket = this.normalizeBucketName(bucketName);
        const response = await axios.get(`${this.endpoint}/${bucket}`, {
            timeout: 8000,
            headers: this.buildAwsHeaders(session),
            validateStatus: (status) => status >= 200 && status < 500
        });

        if (response.status >= 400) {
            throw new Error(`Floci returned HTTP ${response.status} while listing objects`);
        }

        return {
            bucket,
            objects: this.extractXmlValues(response.data, 'Key').map((key) => ({ key })),
            raw: response.data
        };
    }

    async createQueue(sessionId, queueName) {
        const session = this.requireSession(sessionId);
        const queue = this.normalizeQueueName(queueName);
        const response = await this.callSqs(session, {
            Action: 'CreateQueue',
            QueueName: queue,
            Version: '2012-11-05'
        });

        const queueUrl = this.extractXmlValues(response.data, 'QueueUrl')[0]
            || `${this.endpoint}/${session.accountId}/${queue}`;

        return { queueName: queue, queueUrl };
    }

    async sendMessage(sessionId, queueUrl, messageBody) {
        const session = this.requireSession(sessionId);
        const parsedQueue = this.parseQueueUrl(queueUrl, session);
        const body = String(messageBody || '');

        if (Buffer.byteLength(body, 'utf8') > MAX_OBJECT_BYTES) {
            throw new Error('Message body is too large for the browser lab terminal');
        }

        const response = await this.callSqs(session, {
            Action: 'SendMessage',
            QueueUrl: parsedQueue.queueUrl,
            MessageBody: body,
            Version: '2012-11-05'
        });

        const messageId = this.extractXmlValues(response.data, 'MessageId')[0] || 'queued-message';
        return {
            queueUrl: parsedQueue.queueUrl,
            messageId,
            bytes: Buffer.byteLength(body, 'utf8')
        };
    }

    async receiveMessage(sessionId, queueUrl) {
        const session = this.requireSession(sessionId);
        const parsedQueue = this.parseQueueUrl(queueUrl, session);
        const response = await this.callSqs(session, {
            Action: 'ReceiveMessage',
            QueueUrl: parsedQueue.queueUrl,
            MaxNumberOfMessages: '5',
            Version: '2012-11-05'
        });

        const bodies = this.extractXmlValues(response.data, 'Body');
        return {
            queueUrl: parsedQueue.queueUrl,
            messages: bodies.map((body, index) => ({ id: index + 1, body }))
        };
    }

    async executeTerminalCommand(sessionId, command) {
        const session = this.requireSession(sessionId);
        const input = String(command || '').trim();

        if (!input) {
            return { output: '', clear: false };
        }

        if (input === 'clear') {
            return { output: '', clear: true };
        }

        if (input === 'help') {
            return {
                clear: false,
                output: [
                    'Allowed Cloud Lab commands:',
                    '  status',
                    '  session',
                    '  aws s3 ls',
                    '  aws s3 mb s3://bucket-name',
                    '  aws s3 ls s3://bucket-name',
                    '  aws s3 cp "hello lab" s3://bucket-name/file.txt',
                    '  aws s3 cp "{\\"source\\":\\"webutilspro\\"}" s3://bucket-name/file.json',
                    '  aws s3api create-bucket --bucket bucket-name',
                    '  aws s3api list-buckets',
                    '  aws s3api list-objects-v2 --bucket bucket-name',
                    '  put s3://bucket-name/file.txt hello lab',
                    '  aws sqs create-queue --queue-name queue-name',
                    '  aws sqs send-message --queue-url http://127.0.0.1:4566/account-id/queue-name --message-body "hello lab"',
                    '  aws sqs receive-message --queue-url http://127.0.0.1:4566/account-id/queue-name'
                ].join('\n')
            };
        }

        if (input === 'status') {
            const status = await this.getStatus();
            return { clear: false, output: JSON.stringify(status, null, 2) };
        }

        if (input === 'session') {
            return {
                clear: false,
                output: [
                    `sessionId=${session.sessionId}`,
                    `accountId=${session.accountId}`,
                    `region=${session.region}`,
                    `endpoint=${session.endpoint}`,
                    `expiresAt=${session.expiresAt}`
                ].join('\n')
            };
        }

        const parsed = this.parseLabCommand(input);
        if (!parsed) {
            throw new Error('Command is not allowed in the managed lab terminal. Type "help" for supported commands.');
        }

        if (parsed.action === 'createBucket') {
            const result = await this.createBucket(sessionId, parsed.bucket);
            return { clear: false, output: `make_bucket: ${result.location}` };
        }

        if (parsed.action === 'listBuckets') {
            const result = await this.listBuckets(sessionId);
            const lines = result.buckets.map((bucket) => bucket.name);
            return { clear: false, output: lines.length ? lines.join('\n') : '(no buckets)' };
        }

        if (parsed.action === 'putObject') {
            const result = await this.putObject(sessionId, parsed.bucket, parsed.key, parsed.body);
            return { clear: false, output: `upload: ${result.uri} (${result.bytes} bytes)` };
        }

        if (parsed.action === 'listObjects') {
            const result = await this.listObjects(sessionId, parsed.bucket);
            const lines = result.objects.map((object) => object.key);
            return { clear: false, output: lines.length ? lines.join('\n') : `(no objects in s3://${result.bucket})` };
        }

        if (parsed.action === 'createQueue') {
            const result = await this.createQueue(sessionId, parsed.queueName);
            return {
                clear: false,
                output: [
                    `queue_url: ${result.queueUrl}`,
                    `export QUEUE_URL=${result.queueUrl}`
                ].join('\n')
            };
        }

        if (parsed.action === 'sendMessage') {
            const result = await this.sendMessage(sessionId, parsed.queueUrl, parsed.messageBody);
            return { clear: false, output: `sent: ${result.messageId} (${result.bytes} bytes)` };
        }

        if (parsed.action === 'receiveMessage') {
            const result = await this.receiveMessage(sessionId, parsed.queueUrl);
            if (!result.messages.length) {
                return { clear: false, output: `(no messages in ${result.queueUrl})` };
            }

            return {
                clear: false,
                output: result.messages.map((message) => `[${message.id}] ${message.body}`).join('\n')
            };
        }

        throw new Error('Unsupported command');
    }

    getBlueprint() {
        return {
            name: 'WebUtilsPro Cloud Lab',
            endpoint: this.endpoint,
            region: this.region,
            ttlMinutes: SESSION_TTL_MINUTES,
            services: [
                { id: 's3', name: 'Amazon S3', category: 'Storage', state: 'ready' },
                { id: 'sqs', name: 'Amazon SQS', category: 'Messaging', state: 'ready' },
                { id: 'sns', name: 'Amazon SNS', category: 'Messaging', state: 'ready' },
                { id: 'dynamodb', name: 'DynamoDB', category: 'Database', state: 'ready' },
                { id: 'lambda', name: 'AWS Lambda', category: 'Compute', state: 'docker-backed' },
                { id: 'apigateway', name: 'API Gateway', category: 'Networking', state: 'ready' },
                { id: 'eventbridge', name: 'EventBridge', category: 'Events', state: 'ready' },
                { id: 'cloudwatch', name: 'CloudWatch Logs', category: 'Observability', state: 'ready' }
            ],
            dockerCompose: [
                'services:',
                '  floci:',
                '    image: floci/floci:latest',
                '    ports:',
                '      - "127.0.0.1:4566:4566"',
                '      - "127.0.0.1:6379-6399:6379-6399"',
                '      - "127.0.0.1:7001-7099:7001-7099"',
                '    volumes:',
                '      - /var/run/docker.sock:/var/run/docker.sock',
                '      - floci-data:/app/data',
                '    environment:',
                '      FLOCI_STORAGE_MODE: hybrid',
                '      FLOCI_STORAGE_PERSISTENT_PATH: /app/data',
                '      FLOCI_DEFAULT_REGION: us-east-1',
                'volumes:',
                '  floci-data:'
            ].join('\n'),
            environment: {
                AWS_ENDPOINT_URL: this.endpoint,
                AWS_DEFAULT_REGION: this.region,
                AWS_ACCESS_KEY_ID: '12-digit session account id',
                AWS_SECRET_ACCESS_KEY: 'test'
            }
        };
    }

    buildReplayPlan({ target = 'sqs', request, session }) {
        const safeTarget = ['s3', 'sqs', 'sns', 'lambda', 'eventbridge'].includes(target) ? target : 'sqs';
        const payload = {
            method: request.method,
            headers: request.headers,
            query: request.query,
            body: request.body,
            receivedAt: request.receivedAt,
            source: 'webutilspro-webhook-inspector'
        };

        const compactPayload = JSON.stringify(payload);
        const prettyPayload = JSON.stringify(payload, null, 2);
        const baseEnv = [
            `export AWS_ENDPOINT_URL=${this.endpoint}`,
            `export AWS_DEFAULT_REGION=${session.region}`,
            `export AWS_ACCESS_KEY_ID=${session.accountId}`,
            'export AWS_SECRET_ACCESS_KEY=test'
        ];

        const commands = {
            s3: [
                ...baseEnv,
                'aws s3 mb s3://webhook-payloads',
                `printf '${this.escapeShell(prettyPayload)}' > webhook-event.json`,
                'aws s3 cp webhook-event.json s3://webhook-payloads/latest.json'
            ],
            sqs: [
                ...baseEnv,
                'aws sqs create-queue --queue-name webhook-events',
                `aws sqs send-message --queue-url $AWS_ENDPOINT_URL/${session.accountId}/webhook-events --message-body '${this.escapeShell(compactPayload)}'`
            ],
            sns: [
                ...baseEnv,
                'TOPIC_ARN=$(aws sns create-topic --name webhook-events --query TopicArn --output text)',
                `aws sns publish --topic-arn $TOPIC_ARN --message '${this.escapeShell(compactPayload)}'`
            ],
            lambda: [
                ...baseEnv,
                `aws lambda invoke --function-name webhook-handler --payload '${this.escapeShell(compactPayload)}' response.json`,
                'cat response.json'
            ],
            eventbridge: [
                ...baseEnv,
                `aws events put-events --entries '[{"Source":"webutilspro.webhook","DetailType":"CapturedWebhook","Detail":"${this.escapeJsonString(compactPayload)}","EventBusName":"default"}]'`
            ]
        };

        return {
            target: safeTarget,
            sessionId: session.sessionId,
            accountId: session.accountId,
            payload,
            commands: commands[safeTarget],
            note: 'This endpoint prepares a replay plan. Execute these commands from your secured backend worker or add AWS SDK execution after sandbox limits are in place.'
        };
    }

    createAccountId() {
        const random = crypto.randomInt(100000000000, 999999999999);
        return String(random);
    }

    requireSession(sessionId) {
        const session = this.getSession(sessionId);
        if (!session) {
            throw new Error('Session not found or expired');
        }

        return session;
    }

    buildAwsHeaders(session) {
        return {
            'x-amz-date': new Date().toISOString().replace(/[:-]|\.\d{3}/g, ''),
            'x-amz-security-token': session.sessionId,
            authorization: `AWS4-HMAC-SHA256 Credential=${session.accountId}/${this.region}/s3/aws4_request, SignedHeaders=host;x-amz-date, Signature=webutilsprolab`
        };
    }

    async callSqs(session, params) {
        const form = new URLSearchParams(params);
        const response = await axios.post(`${this.endpoint}/`, form.toString(), {
            timeout: 8000,
            headers: {
                ...this.buildAwsHeaders(session),
                'content-type': 'application/x-www-form-urlencoded; charset=utf-8'
            },
            validateStatus: (status) => status >= 200 && status < 500
        });

        if (response.status >= 400) {
            throw new Error(`Floci returned HTTP ${response.status} while executing SQS command`);
        }

        return response;
    }

    parseLabCommand(input) {
        const createBucketMatch = input.match(/^aws\s+s3\s+mb\s+s3:\/\/([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])$/i)
            || input.match(/^aws\s+s3api\s+create-bucket\s+--bucket\s+([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])$/i);
        if (createBucketMatch) {
            return { action: 'createBucket', bucket: createBucketMatch[1] };
        }

        if (/^aws\s+s3\s+ls$/i.test(input) || /^aws\s+s3api\s+list-buckets$/i.test(input)) {
            return { action: 'listBuckets' };
        }

        const listObjectsMatch = input.match(/^aws\s+s3\s+ls\s+s3:\/\/([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])\/?$/i)
            || input.match(/^aws\s+s3api\s+list-objects-v2\s+--bucket\s+([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])$/i);
        if (listObjectsMatch) {
            return { action: 'listObjects', bucket: listObjectsMatch[1] };
        }

        const putObjectMatch = input.match(/^put\s+s3:\/\/([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])\/([^\s]+)\s+([\s\S]+)$/i);
        if (putObjectMatch) {
            return {
                action: 'putObject',
                bucket: putObjectMatch[1],
                key: putObjectMatch[2],
                body: this.unquoteShellLiteral(putObjectMatch[3])
            };
        }

        const cpObjectMatch = input.match(/^aws\s+s3\s+cp\s+((?:"(?:\\.|[^"\\])*")|(?:'(?:\\.|[^'\\])*'))\s+s3:\/\/([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])\/([^\s]+)$/i);
        if (cpObjectMatch) {
            return {
                action: 'putObject',
                bucket: cpObjectMatch[2],
                key: cpObjectMatch[3],
                body: this.unquoteShellLiteral(cpObjectMatch[1])
            };
        }

        const createQueueMatch = input.match(/^aws\s+sqs\s+create-queue\s+--queue-name\s+([a-z0-9_-]{1,80})$/i);
        if (createQueueMatch) {
            return { action: 'createQueue', queueName: createQueueMatch[1] };
        }

        const receiveMessageMatch = input.match(/^aws\s+sqs\s+receive-message\s+--queue-url\s+(\S+)$/i);
        if (receiveMessageMatch) {
            return { action: 'receiveMessage', queueUrl: receiveMessageMatch[1] };
        }

        const sendMessageMatch = input.match(/^aws\s+sqs\s+send-message\s+--queue-url\s+(\S+)\s+--message-body\s+([\s\S]+)$/i);
        if (sendMessageMatch) {
            return {
                action: 'sendMessage',
                queueUrl: sendMessageMatch[1],
                messageBody: this.unquoteShellLiteral(sendMessageMatch[2])
            };
        }

        return null;
    }

    normalizeBucketName(bucketName) {
        const bucket = String(bucketName || '').trim().toLowerCase();
        if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket)) {
            throw new Error('Invalid bucket name. Use 3-63 lowercase letters, numbers, dots, or hyphens.');
        }

        return bucket;
    }

    normalizeObjectKey(key) {
        const objectKey = String(key || '').trim();
        if (!objectKey || objectKey.includes('..') || objectKey.startsWith('/')) {
            throw new Error('Invalid object key');
        }

        return objectKey;
    }

    normalizeQueueName(queueName) {
        const queue = String(queueName || '').trim();
        if (!/^[A-Za-z0-9_-]{1,80}$/.test(queue)) {
            throw new Error('Invalid queue name. Use 1-80 letters, numbers, underscores, or hyphens.');
        }

        return queue;
    }

    parseQueueUrl(queueUrl, session) {
        const value = String(queueUrl || '').trim();
        if (value === '$QUEUE_URL') {
            throw new Error('Replace $QUEUE_URL with the queue_url returned by create-queue.');
        }

        let parsed;
        try {
            parsed = new URL(value);
        } catch {
            throw new Error('Invalid queue URL');
        }

        if (parsed.origin !== new URL(this.endpoint).origin) {
            throw new Error('Queue URL must belong to the current Cloud Lab endpoint');
        }

        const parts = parsed.pathname.split('/').filter(Boolean);
        if (parts.length !== 2 || parts[0] !== session.accountId) {
            throw new Error('Queue URL must match the current lab session account');
        }

        return {
            accountId: parts[0],
            queueName: this.normalizeQueueName(parts[1]),
            queueUrl: `${this.endpoint}/${parts[0]}/${parts[1]}`
        };
    }

    extractXmlValues(xml, tagName) {
        const values = [];
        const pattern = new RegExp(`<${tagName}>([^<]*)<\\/${tagName}>`, 'g');
        let match;

        while ((match = pattern.exec(String(xml || ''))) !== null) {
            values.push(this.decodeXml(match[1]));
        }

        return values;
    }

    decodeXml(value) {
        return String(value)
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'");
    }

    escapeShell(value) {
        return String(value).replace(/'/g, "'\\''");
    }

    escapeJsonString(value) {
        return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    }

    unquoteShellLiteral(value) {
        const input = String(value || '').trim();
        if (input.length < 2) return input;

        const quote = input[0];
        if ((quote !== '"' && quote !== "'") || input[input.length - 1] !== quote) {
            return input;
        }

        const inner = input.slice(1, -1);
        if (quote === '"') {
            return inner.replace(/\\(["\\$`])/g, '$1');
        }

        return inner.replace(/\\'/g, "'");
    }
}

module.exports = new FlociService();
