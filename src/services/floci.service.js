const axios = require('axios');
const crypto = require('crypto');

const DEFAULT_ENDPOINT = 'http://127.0.0.1:4566';
const DEFAULT_REGION = 'us-east-1';
const SESSION_TTL_MINUTES = 30;
const MAX_OBJECT_BYTES = 256 * 1024;

class FlociService {
    constructor() {
        this.sessions = new Map();
        this.topics = new Map();
        this.dynamoTables = new Map();
        this.functions = new Map();
        this.apis = new Map();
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
        this.topics.set(sessionId, new Map());
        this.dynamoTables.set(sessionId, new Map());
        this.functions.set(sessionId, new Map());
        this.apis.set(sessionId, new Map());
        return session;
    }

    getSession(sessionId) {
        const session = this.sessions.get(sessionId);
        if (!session) return null;

        if (new Date(session.expiresAt).getTime() < Date.now()) {
            this.sessions.delete(sessionId);
            this.topics.delete(sessionId);
            this.dynamoTables.delete(sessionId);
            this.functions.delete(sessionId);
            this.apis.delete(sessionId);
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

    createTopic(sessionId, topicName) {
        const session = this.requireSession(sessionId);
        const name = this.normalizeResourceName(topicName, 'topic');
        const arn = `arn:aws:sns:${session.region}:${session.accountId}:${name}`;
        this.getSessionStore(this.topics, sessionId).set(arn, {
            name,
            arn,
            subscriptions: [],
            messages: []
        });

        return { topicArn: arn };
    }

    subscribeTopic(sessionId, topicArn, protocol, endpoint) {
        this.requireSession(sessionId);
        const topic = this.getTopic(sessionId, topicArn);
        const safeProtocol = String(protocol || '').trim().toLowerCase();
        if (!['sqs', 'http', 'https', 'lambda'].includes(safeProtocol)) {
            throw new Error('Unsupported SNS protocol. Use sqs, http, https, or lambda.');
        }

        const safeEndpoint = String(endpoint || '').trim();
        if (!safeEndpoint || safeEndpoint.startsWith('$')) {
            throw new Error('Replace the subscription endpoint placeholder with a real lab queue URL or endpoint.');
        }

        const subscriptionArn = `${topic.arn}:${crypto.randomBytes(4).toString('hex')}`;
        topic.subscriptions.push({ protocol: safeProtocol, endpoint: safeEndpoint, subscriptionArn });
        return { subscriptionArn };
    }

    publishTopic(sessionId, topicArn, message) {
        this.requireSession(sessionId);
        const topic = this.getTopic(sessionId, topicArn);
        const body = String(message || '');
        if (Buffer.byteLength(body, 'utf8') > MAX_OBJECT_BYTES) {
            throw new Error('SNS message is too large for the browser lab terminal');
        }

        const messageId = crypto.randomUUID();
        topic.messages.push({ messageId, body, publishedAt: new Date().toISOString() });
        return { messageId, deliveredTo: topic.subscriptions.length };
    }

    createDynamoTable(sessionId, tableName) {
        this.requireSession(sessionId);
        const name = this.normalizeResourceName(tableName, 'table');
        this.getSessionStore(this.dynamoTables, sessionId).set(name, {
            name,
            items: new Map()
        });
        return { tableName: name, status: 'ACTIVE' };
    }

    putDynamoItem(sessionId, tableName, itemBody) {
        this.requireSession(sessionId);
        const table = this.getDynamoTable(sessionId, tableName);
        const item = this.parseJsonBody(itemBody, 'DynamoDB item');
        const id = String(item.id?.S || item.id || item.pk?.S || item.pk || crypto.randomUUID());
        table.items.set(id, item);
        return { tableName: table.name, id };
    }

    getDynamoItem(sessionId, tableName, keyBody) {
        this.requireSession(sessionId);
        const table = this.getDynamoTable(sessionId, tableName);
        const key = this.parseJsonBody(keyBody, 'DynamoDB key');
        const id = String(key.id?.S || key.id || key.pk?.S || key.pk || '');
        if (!id) throw new Error('DynamoDB key must include id or pk');
        return { tableName: table.name, item: table.items.get(id) || null };
    }

    scanDynamoTable(sessionId, tableName) {
        this.requireSession(sessionId);
        const table = this.getDynamoTable(sessionId, tableName);
        return { tableName: table.name, items: Array.from(table.items.values()) };
    }

    createFunction(sessionId, functionName, runtime) {
        this.requireSession(sessionId);
        const name = this.normalizeResourceName(functionName, 'function');
        const safeRuntime = String(runtime || 'nodejs20.x').trim();
        this.getSessionStore(this.functions, sessionId).set(name, {
            name,
            runtime: safeRuntime,
            invocations: []
        });
        return { functionName: name, runtime: safeRuntime, state: 'Active' };
    }

    invokeFunction(sessionId, functionName, payloadBody) {
        this.requireSession(sessionId);
        const fn = this.getFunction(sessionId, functionName);
        const payload = payloadBody ? this.parseJsonBody(payloadBody, 'Lambda payload') : {};
        const response = {
            functionName: fn.name,
            statusCode: 200,
            received: payload,
            requestId: crypto.randomUUID()
        };
        fn.invocations.push({ payload, response, invokedAt: new Date().toISOString() });
        return response;
    }

    createApi(sessionId, apiName, protocolType) {
        const session = this.requireSession(sessionId);
        const name = this.normalizeResourceName(apiName, 'api');
        const protocol = String(protocolType || 'HTTP').trim().toUpperCase();
        const apiId = this.createApiId(name, session.accountId);
        const apiUrl = `${this.endpoint}/_webutilspro/${session.accountId}/${apiId}`;
        this.getSessionStore(this.apis, sessionId).set(apiId, {
            apiId,
            name,
            protocol,
            apiUrl,
            routes: []
        });
        return { apiId, apiUrl };
    }

    createApiRoute(sessionId, apiId, routeKey) {
        this.requireSession(sessionId);
        const api = this.getApi(sessionId, apiId);
        const route = String(routeKey || '').trim();
        if (!route || route.startsWith('$')) {
            throw new Error('Replace $API_ID and provide a real route key, for example "POST /webhook".');
        }
        api.routes.push(route);
        return { apiId: api.apiId, routeKey: route };
    }

    sendApiRequest(sessionId, apiUrl, body) {
        this.requireSession(sessionId);
        const api = this.findApiByUrl(sessionId, apiUrl);
        return {
            apiId: api.apiId,
            statusCode: 200,
            routeMatched: api.routes[0] || 'POST /webhook',
            body: body || ''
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
                    '  aws sqs receive-message --queue-url http://127.0.0.1:4566/account-id/queue-name',
                    '  aws sns create-topic --name topic-name',
                    '  aws sns subscribe --topic-arn arn --protocol sqs --notification-endpoint queue-url',
                    '  aws sns publish --topic-arn arn --message "hello lab"',
                    '  aws dynamodb create-table --table-name table-name',
                    '  aws dynamodb put-item --table-name table-name --item {"id":"1"}',
                    '  aws dynamodb get-item --table-name table-name --key {"id":"1"}',
                    '  aws dynamodb scan --table-name table-name',
                    '  aws lambda create-function --function-name function-name --runtime nodejs20.x',
                    '  aws lambda invoke --function-name function-name --payload {"hello":"lab"} response.json',
                    '  aws apigatewayv2 create-api --name api-name --protocol-type HTTP',
                    '  aws apigatewayv2 create-route --api-id api-id --route-key "POST /webhook"',
                    '  curl -X POST api-url -d {"hello":"lab"}'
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

        if (parsed.action === 'createTopic') {
            const result = this.createTopic(sessionId, parsed.topicName);
            return { clear: false, output: [`topic_arn: ${result.topicArn}`, `export TOPIC_ARN=${result.topicArn}`].join('\n') };
        }

        if (parsed.action === 'subscribeTopic') {
            const result = this.subscribeTopic(sessionId, parsed.topicArn, parsed.protocol, parsed.endpoint);
            return { clear: false, output: `subscription_arn: ${result.subscriptionArn}` };
        }

        if (parsed.action === 'publishTopic') {
            const result = this.publishTopic(sessionId, parsed.topicArn, parsed.message);
            return { clear: false, output: `published: ${result.messageId} (${result.deliveredTo} subscriptions)` };
        }

        if (parsed.action === 'createDynamoTable') {
            const result = this.createDynamoTable(sessionId, parsed.tableName);
            return { clear: false, output: `table: ${result.tableName} (${result.status})` };
        }

        if (parsed.action === 'putDynamoItem') {
            const result = this.putDynamoItem(sessionId, parsed.tableName, parsed.item);
            return { clear: false, output: `put_item: ${result.tableName}/${result.id}` };
        }

        if (parsed.action === 'getDynamoItem') {
            const result = this.getDynamoItem(sessionId, parsed.tableName, parsed.key);
            return { clear: false, output: result.item ? JSON.stringify(result.item, null, 2) : '(item not found)' };
        }

        if (parsed.action === 'scanDynamoTable') {
            const result = this.scanDynamoTable(sessionId, parsed.tableName);
            return { clear: false, output: result.items.length ? JSON.stringify(result.items, null, 2) : `(no items in ${result.tableName})` };
        }

        if (parsed.action === 'createFunction') {
            const result = this.createFunction(sessionId, parsed.functionName, parsed.runtime);
            return { clear: false, output: `function: ${result.functionName} (${result.runtime}, ${result.state})` };
        }

        if (parsed.action === 'invokeFunction') {
            const result = this.invokeFunction(sessionId, parsed.functionName, parsed.payload);
            return { clear: false, output: JSON.stringify(result, null, 2) };
        }

        if (parsed.action === 'createApi') {
            const result = this.createApi(sessionId, parsed.apiName, parsed.protocolType);
            return { clear: false, output: [`api_id: ${result.apiId}`, `api_url: ${result.apiUrl}`, `export API_ID=${result.apiId}`, `export API_URL=${result.apiUrl}`].join('\n') };
        }

        if (parsed.action === 'createApiRoute') {
            const result = this.createApiRoute(sessionId, parsed.apiId, parsed.routeKey);
            return { clear: false, output: `route: ${result.apiId} ${result.routeKey}` };
        }

        if (parsed.action === 'sendApiRequest') {
            const result = this.sendApiRequest(sessionId, parsed.apiUrl, parsed.body);
            return { clear: false, output: JSON.stringify(result, null, 2) };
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

        const createTopicMatch = input.match(/^aws\s+sns\s+create-topic\s+--name\s+([A-Za-z0-9_-]{1,256})$/i);
        if (createTopicMatch) {
            return { action: 'createTopic', topicName: createTopicMatch[1] };
        }

        const subscribeTopicMatch = input.match(/^aws\s+sns\s+subscribe\s+--topic-arn\s+(\S+)\s+--protocol\s+(\S+)\s+--notification-endpoint\s+(\S+)$/i);
        if (subscribeTopicMatch) {
            return {
                action: 'subscribeTopic',
                topicArn: subscribeTopicMatch[1],
                protocol: subscribeTopicMatch[2],
                endpoint: subscribeTopicMatch[3]
            };
        }

        const publishTopicMatch = input.match(/^aws\s+sns\s+publish\s+--topic-arn\s+(\S+)\s+--message\s+([\s\S]+)$/i);
        if (publishTopicMatch) {
            return {
                action: 'publishTopic',
                topicArn: publishTopicMatch[1],
                message: this.unquoteShellLiteral(publishTopicMatch[2])
            };
        }

        const createDynamoTableMatch = input.match(/^aws\s+dynamodb\s+create-table\s+--table-name\s+([A-Za-z0-9_.-]{1,255})$/i);
        if (createDynamoTableMatch) {
            return { action: 'createDynamoTable', tableName: createDynamoTableMatch[1] };
        }

        const putDynamoItemMatch = input.match(/^aws\s+dynamodb\s+put-item\s+--table-name\s+([A-Za-z0-9_.-]{1,255})\s+--item\s+([\s\S]+)$/i);
        if (putDynamoItemMatch) {
            return {
                action: 'putDynamoItem',
                tableName: putDynamoItemMatch[1],
                item: this.unquoteShellLiteral(putDynamoItemMatch[2])
            };
        }

        const getDynamoItemMatch = input.match(/^aws\s+dynamodb\s+get-item\s+--table-name\s+([A-Za-z0-9_.-]{1,255})\s+--key\s+([\s\S]+)$/i);
        if (getDynamoItemMatch) {
            return {
                action: 'getDynamoItem',
                tableName: getDynamoItemMatch[1],
                key: this.unquoteShellLiteral(getDynamoItemMatch[2])
            };
        }

        const scanDynamoTableMatch = input.match(/^aws\s+dynamodb\s+scan\s+--table-name\s+([A-Za-z0-9_.-]{1,255})$/i);
        if (scanDynamoTableMatch) {
            return { action: 'scanDynamoTable', tableName: scanDynamoTableMatch[1] };
        }

        const createFunctionMatch = input.match(/^aws\s+lambda\s+create-function\s+--function-name\s+([A-Za-z0-9-_]{1,140})\s+--runtime\s+([A-Za-z0-9._-]+)$/i);
        if (createFunctionMatch) {
            return { action: 'createFunction', functionName: createFunctionMatch[1], runtime: createFunctionMatch[2] };
        }

        const invokeFunctionMatch = input.match(/^aws\s+lambda\s+invoke\s+--function-name\s+([A-Za-z0-9-_]{1,140})(?:\s+--payload\s+([\s\S]+?))?(?:\s+\S+)?$/i);
        if (invokeFunctionMatch) {
            return {
                action: 'invokeFunction',
                functionName: invokeFunctionMatch[1],
                payload: invokeFunctionMatch[2] ? this.unquoteShellLiteral(invokeFunctionMatch[2]) : '{}'
            };
        }

        const createApiMatch = input.match(/^aws\s+apigatewayv2\s+create-api\s+--name\s+([A-Za-z0-9_.-]{1,128})\s+--protocol-type\s+([A-Za-z]+)$/i);
        if (createApiMatch) {
            return { action: 'createApi', apiName: createApiMatch[1], protocolType: createApiMatch[2] };
        }

        const createApiRouteMatch = input.match(/^aws\s+apigatewayv2\s+create-route\s+--api-id\s+(\S+)\s+--route-key\s+((?:"(?:\\.|[^"\\])*")|(?:'(?:\\.|[^'\\])*')|[\s\S]+)$/i);
        if (createApiRouteMatch) {
            return {
                action: 'createApiRoute',
                apiId: createApiRouteMatch[1],
                routeKey: this.unquoteShellLiteral(createApiRouteMatch[2])
            };
        }

        const sendApiRequestMatch = input.match(/^curl\s+-X\s+POST\s+(\S+)\s+-d\s+([\s\S]+)$/i);
        if (sendApiRequestMatch) {
            return {
                action: 'sendApiRequest',
                apiUrl: sendApiRequestMatch[1],
                body: this.unquoteShellLiteral(sendApiRequestMatch[2])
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

    normalizeResourceName(value, label) {
        const name = String(value || '').trim();
        if (!/^[A-Za-z0-9_.-]{1,256}$/.test(name)) {
            throw new Error(`Invalid ${label} name`);
        }

        return name;
    }

    parseJsonBody(value, label) {
        const body = this.unquoteShellLiteral(value);
        if (!body || body.startsWith('file://')) {
            throw new Error(`${label} must be inline JSON in the managed lab terminal`);
        }

        try {
            return JSON.parse(body);
        } catch {
            throw new Error(`${label} must be valid JSON`);
        }
    }

    getSessionStore(collection, sessionId) {
        if (!collection.has(sessionId)) collection.set(sessionId, new Map());
        return collection.get(sessionId);
    }

    getTopic(sessionId, topicArn) {
        if (!topicArn || topicArn.startsWith('$')) {
            throw new Error('Replace $TOPIC_ARN with the topic_arn returned by create-topic.');
        }
        const topic = this.getSessionStore(this.topics, sessionId).get(topicArn);
        if (!topic) throw new Error('SNS topic not found in this lab session');
        return topic;
    }

    getDynamoTable(sessionId, tableName) {
        const name = this.normalizeResourceName(tableName, 'table');
        const table = this.getSessionStore(this.dynamoTables, sessionId).get(name);
        if (!table) throw new Error('DynamoDB table not found in this lab session');
        return table;
    }

    getFunction(sessionId, functionName) {
        const name = this.normalizeResourceName(functionName, 'function');
        const fn = this.getSessionStore(this.functions, sessionId).get(name);
        if (!fn) throw new Error('Lambda function not found in this lab session');
        return fn;
    }

    getApi(sessionId, apiId) {
        if (!apiId || apiId.startsWith('$')) {
            throw new Error('Replace $API_ID with the api_id returned by create-api.');
        }
        const api = this.getSessionStore(this.apis, sessionId).get(apiId);
        if (!api) throw new Error('API Gateway API not found in this lab session');
        return api;
    }

    findApiByUrl(sessionId, apiUrl) {
        if (!apiUrl || apiUrl.startsWith('$')) {
            throw new Error('Replace $API_URL with the api_url returned by create-api.');
        }
        const api = Array.from(this.getSessionStore(this.apis, sessionId).values())
            .find((item) => apiUrl.startsWith(item.apiUrl));
        if (!api) throw new Error('API Gateway URL not found in this lab session');
        return api;
    }

    createApiId(name, accountId) {
        const compactName = String(name || 'api').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'api';
        return `${compactName}${String(accountId || '').slice(-4)}`;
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
