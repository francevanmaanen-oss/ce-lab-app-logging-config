# ce-lab-app-logging-config

A simple Node.js web application with structured JSON logging, configured to ship logs to AWS CloudWatch Logs via the CloudWatch Agent.

---

## Overview

This project demonstrates how to:
- Emit structured JSON logs from a Node.js/Express application
- Install and configure the CloudWatch Agent on an EC2 instance
- Ship application logs to CloudWatch Logs
- Query logs using CloudWatch Logs Insights
- Set retention policies on log groups

---

## Steps to Deploy and Configure

### 1. Launch EC2 Instance
- Launch an Amazon Linux 2 EC2 instance (t2.micro or t3.micro is sufficient)
- Attach an IAM role with `CloudWatchAgentServerPolicy` and `CloudWatchLogsFullAccess`

### 2. Install CloudWatch Agent
```bash
wget https://s3.amazonaws.com/amazoncloudwatch-agent/amazon_linux/amd64/latest/amazon-cloudwatch-agent.rpm
sudo rpm -U ./amazon-cloudwatch-agent.rpm
```

### 3. Install Node.js and Dependencies
```bash
curl -fsSL https://rpm.nodesource.com/setup_18.x | sudo bash -
sudo yum install -y nodejs
cd /home/ec2-user/app
npm init -y
npm install express winston uuid@9
```

### 4. Configure CloudWatch Agent
```bash
sudo mkdir -p /opt/aws/amazon-cloudwatch-agent/etc/
sudo nano /opt/aws/amazon-cloudwatch-agent/etc/config.json
```

Paste the following config:
```json
{
  "logs": {
    "logs_collected": {
      "files": {
        "collect_list": [
          {
            "file_path": "/home/ec2-user/app/application.log",
            "log_group_name": "/aws/application/api",
            "log_stream_name": "{instance_id}",
            "timezone": "UTC",
            "timestamp_format": "%Y-%m-%dT%H:%M:%S"
          }
        ]
      }
    }
  }
}
```

Start the agent:
```bash
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl \
  -a fetch-config \
  -m ec2 \
  -s \
  -c file:/opt/aws/amazon-cloudwatch-agent/etc/config.json
```

### 5. Start the Application
```bash
cd /home/ec2-user/app
node server.js
```

### 6. Generate Traffic
```bash
curl http://localhost:5000/
curl http://localhost:5000/health
curl -X POST http://localhost:5000/order \
  -H "Content-Type: application/json" \
  -d '{"amount": 99.99, "items": 3, "user_id": "user-123"}'

for i in {1..50}; do
  curl http://localhost:5000/ &
done
```

### 7. Set Retention Policy
```bash
aws logs put-retention-policy \
  --log-group-name /aws/application/api \
  --retention-in-days 30
```

---

## How to Verify Logs Are Working

```bash
# Check the local log file is being written
cat /home/ec2-user/app/application.log

# Check the log group exists in CloudWatch
aws logs describe-log-groups --log-group-name-prefix /aws/application/api

# Check log streams
aws logs describe-log-streams --log-group-name /aws/application/api

# Get recent log events
aws logs get-log-events \
  --log-group-name /aws/application/api \
  --log-stream-name i-your-instance-id \
  --limit 10
```

You can also go to **CloudWatch → Logs → Logs Insights** in the AWS Console and run queries against `/aws/application/api`.

---

## CloudWatch Logs Insights Queries

Find all order_created events:
```
fields @timestamp, @message
| filter message = "order_created"
| sort @timestamp desc
| limit 20
```

Count events by type:
```
fields message
| stats count() by message
| sort count() desc
```

Calculate average order amount:
```
fields amount
| filter message = "order_created"
| stats avg(amount) as avg_order, count() as total_orders
```

Track requests by correlation ID:
```
fields @timestamp, message, @message
| filter correlation_id = "your-correlation-id"
| sort @timestamp asc
```

---

## Challenges Faced and Solutions

| Challenge | Solution |
|-----------|----------|
| `dpkg: command not found` | EC2 runs Amazon Linux, not Ubuntu — used `rpm` installer instead |
| `Unable to locate credentials` | Attached IAM role to EC2 instance instead of configuring credentials manually |
| `uuid` ESM module error | Downgraded to `uuid@9` which supports CommonJS `require()` |
| `AccessDeniedException` on log queries | Attached `CloudWatchLogsFullAccess` policy to the EC2 IAM role |
| `application.log` not created | `server.js` uses Winston's File transport which creates the file automatically on first log entry |

---

## Reflection Questions

**1. Why use structured logging instead of plain text?**
Structured logs are machine-readable JSON, so you can actually search, filter, and query them — try doing `filter amount > 50` on a plain text log.

**2. What sensitive data should never be logged?**
Passwords, API keys, credit card numbers, SSNs, email addresses, and anything that could identify a specific person.

**3. How does correlation ID help debugging?**
You tag every request with a unique ID at entry, so you can trace exactly what happened across multiple services for that one request end to end.

**4. What retention period should you use?**
Depends on your compliance requirements — 30 days is fine for most apps, 90 days for auditing, 1 year if regulations require it. Longer = more cost.

**5. How can you reduce CloudWatch Logs costs?**
Only log `warn`/`error` in production instead of `info`, set short retention on noisy log groups, and use metric filters to extract what you need instead of storing everything.