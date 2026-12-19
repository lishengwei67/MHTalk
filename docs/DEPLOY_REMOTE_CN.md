# MHTalk 远程服务器部署说明

本文记录 MHTalk 在 Linux 服务器上的部署流程，包含当前的开发演示部署和正式 HTTPS 部署。项目后端使用 PostgreSQL 与 Redis；不使用 MySQL。

## 部署方式

| 模式 | 访问地址 | 用途 | 运行方式 |
|---|---|---|---|
| 开发演示 | `http://<服务器公网 IP>:5173`，API `:8001` | 联调、试用 | `docker-compose.yml`、Django `runserver`、Vite |
| 正式部署 | `https://<域名>` | 长期对外服务 | `docker-compose.prod.yml`、Uvicorn、Caddy、PostgreSQL、Redis |

开发演示开启了 Django 调试模式，并直接暴露 Vite 与后端端口。`ALLOWED_HOSTS=*` 允许任意 Host；云安全组和系统防火墙允许任意来源的 TCP 流量时，任何 IP 都能连接 5173/8001。公开试用可以短期使用；长期运行应配置域名和 HTTPS，并使用正式 Compose 配置。不要将 5432（PostgreSQL）或 6379（Redis）映射到公网。

## 服务器要求

- Linux x86-64，建议使用仍受支持的发行版。本文现有服务器为 CentOS 8，虽已成功安装 Docker CE，但 CentOS 8 已停止维护；长期生产环境建议迁移到受支持的 Rocky Linux、AlmaLinux、Ubuntu 或 Debian。
- 当前演示服务器约有 1.8 GiB 内存和 40 GiB 磁盘。空间足以构建镜像；生产模式建议至少 2 GiB 内存，并按并发和媒体容量扩容。
- Docker Engine、Docker Compose v2 插件、Git。
- 开发演示前端使用 Node.js 20+；本文用 Node 24 容器运行。

## 1. 安装 Docker Engine 和 Compose

CentOS/RHEL 系列可通过 Docker CE 仓库安装：

```bash
sudo dnf -y install dnf-plugins-core
sudo dnf config-manager --add-repo https://download.docker.com/linux/centos/docker-ce.repo
sudo dnf -y install docker-ce docker-ce-cli containerd.io docker-compose-plugin
sudo systemctl enable --now docker
docker --version
docker compose version
```

若服务器使用 Ubuntu/Debian，请按 Docker 官方对应发行版步骤安装 Engine 和 Compose 插件。首次构建需要能访问容器镜像仓库、PyPI/npm 和系统包镜像；网络较慢时可以配置可信的镜像源后重试。

## 2. 获取代码

以 `/opt/mhtalk` 为例：

```bash
sudo git clone https://github.com/MuhammadHaseeb3112/MHTalk.git /opt/mhtalk
cd /opt/mhtalk
```

更新前确保服务器工作区没有未提交修改。`.env`、`.env.prod`、数据库数据和上传文件不要提交到 Git。

## 3. 开发演示部署

### 3.1 创建环境配置

```bash
cd /opt/mhtalk
cp .env.example .env
openssl rand -hex 32   # 生成 SECRET_KEY
openssl rand -hex 24   # 生成数据库密码
nano .env
```

在 `.env` 中设置：

```dotenv
SECRET_KEY=<第一条命令生成的随机值>
DEBUG=True
ALLOWED_HOSTS=*
POSTGRES_DB=mhtalk_db
POSTGRES_USER=mhtalk_user
POSTGRES_PASSWORD=<第二条命令生成的随机值>
DB_ENGINE=django.db.backends.postgresql
DB_NAME=mhtalk_db
DB_USER=mhtalk_user
DB_PASSWORD=<与 POSTGRES_PASSWORD 相同>
DB_HOST=db
DB_PORT=5432
REDIS_URL=redis://redis:6379/0
```

`POSTGRES_*` 用于初始化 PostgreSQL 容器；`DB_*` 是 Django 的连接参数，两组数据库名、用户名和密码必须对应。开发演示默认 `ALLOWED_HOSTS=*`，因此任何来源 IP 都可以访问已开放的 5173/8001 端口。编辑完后不要把 `.env` 发到聊天、工单或 Git 仓库。

### 3.2 启动后端、PostgreSQL 和 Redis

```bash
docker compose up -d --build
docker compose ps
docker compose exec web python manage.py migrate
```

服务端口：

- Django/Channels 后端：宿主机 TCP 8001 → 容器 8000。
- PostgreSQL：只在 Compose 网络内监听 5432。
- Redis：只在 Compose 网络内监听 6379。

数据库文件保存在 Docker named volume `postgres_data` 中。执行 `docker compose down` 会停止并移除容器，但保留这个数据卷；不要使用 `docker compose down -v`，除非确认要删除数据库数据。

### 3.3 启动 Vite 前端

仓库的开发 Compose 文件只启动后端、PostgreSQL 和 Redis。前端可直接在服务器安装 Node.js 20+ 后运行：

```bash
cd /opt/mhtalk/frontend
npm ci
npm run dev -- --host 0.0.0.0
```

也可以用 Node 容器运行。以下方式使用宿主机网络，因为 Vite 配置把 `/api`、`/ws` 和 `/media` 代理到宿主机 `localhost:8001`：

```bash
docker run -d \
  --name mhtalk_frontend \
  --network host \
  --restart unless-stopped \
  -v /opt/mhtalk/frontend:/app \
  -v mhtalk_frontend_node_modules:/app/node_modules \
  -w /app \
  node:24-alpine \
  sh -c 'npm ci && npm run dev -- --host 0.0.0.0'
```

访问 `http://<服务器公网 IP>:5173`。确认浏览器注册和登录流程时，可以打开两个独立浏览器窗口创建两个账号。后端健康检查地址为 `http://<服务器公网 IP>:8001/api/health/`。

### 3.4 防火墙

公网演示开放 TCP 5173 和 8001；既要在云平台安全组开放，也要在服务器本机防火墙放行。若要允许所有 IPv4 来源，在安全组的来源 CIDR 使用 `0.0.0.0/0`；IPv6 使用 `::/0`。CentOS 使用 firewalld 时：

```bash
sudo firewall-cmd --permanent --add-port=5173/tcp
sudo firewall-cmd --permanent --add-port=8001/tcp
sudo firewall-cmd --reload
```

不要开放 PostgreSQL 或 Redis 端口。停止演示服务后，应关闭安全组中 5173 和 8001 的公网规则。

## 4. 正式 HTTPS 部署

正式模式由 Caddy 提供 HTTPS、静态前端和反向代理，Django 使用 Uvicorn；PostgreSQL、Redis 和后台调度器都在 Docker 网络内部。正式部署不需要公开 5173 或 8001。

### 4.1 域名和端口

1. 创建 DNS A 记录，将域名指向服务器公网 IP。
2. 云平台安全组和服务器防火墙放行 TCP 80、443。UDP 443 可用于 HTTP/3。
4. 生产环境只公开 80/443；不公开 PostgreSQL、Redis、Django 或 Vite 的端口。

### 4.2 创建生产配置

```bash
cd /opt/mhtalk
cp deploy/env.prod.example .env.prod
openssl rand -hex 32   # SECRET_KEY
openssl rand -hex 24   # POSTGRES_PASSWORD
nano .env.prod
```

至少填写以下配置：

```dotenv
DOMAIN=chat.example.com
ALLOWED_HOSTS=chat.example.com
CSRF_TRUSTED_ORIGINS=https://chat.example.com
CORS_ALLOWED_ORIGINS=https://chat.example.com
SECRET_KEY=<随机值>
DEBUG=False
POSTGRES_DB=mhtalk
POSTGRES_USER=mhtalk
POSTGRES_PASSWORD=<随机值>
WEB_CONCURRENCY=2
DB_POOL_MAX_SIZE=4
ADMIN_URL=admin/control-<随机路径>/
```

域名必须与 DNS 和三个站点配置相符。当前约 1.8 GiB 内存的服务器先用 `WEB_CONCURRENCY=2`、`DB_POOL_MAX_SIZE=4`，观察内存、连接数和响应时间后再调整。`docker-compose.prod.yml` 使用共享的外部 Docker 网络 `edge`；首次部署需创建一次：

```bash
docker network create edge 2>/dev/null || true
```

### 4.3 启动正式服务

```bash
cd /opt/mhtalk
docker compose -f docker-compose.prod.yml --env-file .env.prod config
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
docker compose -f docker-compose.prod.yml --env-file .env.prod ps
docker compose -f docker-compose.prod.yml --env-file .env.prod exec web python manage.py createsuperuser
```

启动时后端会自动执行数据库迁移。Caddy 会为正确解析到此服务器的域名自动申请 HTTPS 证书。打开 `https://chat.example.com/api/health/`，应看到 `"status": "ok"`，且数据库、缓存和 Channels 均为 `ok`。

Web Push 是可选功能。生成密钥后把它们保存到 `.env.prod`，后续一直复用同一对密钥：

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm web \
  python manage.py generate_vapid_keys --subject mailto:admin@example.com
```

### 4.4 从演示环境切换到正式环境

正式 Compose 使用独立的 Docker volume 和数据库实例，不会自动导入演示环境里的账号或消息。要保留演示数据，先导出并备份，再导入正式 PostgreSQL；否则在确认不需要演示数据后停止开发栈：

```bash
cd /opt/mhtalk
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" --no-owner --no-privileges "$POSTGRES_DB"' > "$HOME/mhtalk-demo.sql"
docker compose down
docker stop mhtalk_frontend
```

备份文件妥善保存后，按正式部署流程启动生产栈，再将转储导入生产数据库：

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T db \
  sh -c 'psql -U "$POSTGRES_USER" "$POSTGRES_DB"' < "$HOME/mhtalk-demo.sql"
```

不要删除演示卷，直到确认正式实例的数据完整。

## 5. 日常运维

### 状态、日志和重启

开发演示：

```bash
cd /opt/mhtalk
docker compose ps
docker compose logs -f web db redis
docker logs -f mhtalk_frontend
docker compose restart web
docker restart mhtalk_frontend
```

正式部署：

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod ps
docker compose -f docker-compose.prod.yml --env-file .env.prod logs -f web caddy db redis scheduler
docker compose -f docker-compose.prod.yml --env-file .env.prod restart web
```

### 更新代码

#### 当前公网演示服务（`115.120.208.37`）

当前运行中的演示服务部署在服务器的 `/opt/mhtalk-dev`，浏览器入口是 `http://115.120.208.37:5173`，后端 API 是 `http://115.120.208.37:8001`。前端由独立的 `mhtalk_frontend` 容器运行；Django、PostgreSQL 和 Redis 由该目录下的 Docker Compose 管理。改完本地代码后，可从项目根目录把源码同步到服务器（不会覆盖服务器 `.env`，也不会传输本地依赖目录）：

```bash
# 在本地 MHTalk 项目根目录执行
rsync -avz \
  --exclude='.git/' \
  --exclude='.env*' \
  --exclude='node_modules/' \
  --exclude='frontend/node_modules/' \
  --exclude='frontend/dist/' \
  --exclude='media/' \
  --exclude='staticfiles/' \
  --exclude='__pycache__/' \
  ./ root@115.120.208.37:/opt/mhtalk-dev/
```

源码同步后，在服务器构建后端镜像、应用数据库迁移并重启服务：

```bash
ssh root@115.120.208.37
cd /opt/mhtalk-dev

# 如果改了 Django 代码或 Python 依赖，构建后端镜像
docker compose build web

# 先应用数据库迁移；没有新迁移时此命令也可以安全执行
docker compose run --rm -T web python manage.py migrate

# 使用新镜像启动后端，并重启挂载源码运行的 Vite 前端
docker compose up -d web
docker restart mhtalk_frontend

# 确认容器状态和后端健康检查
docker compose ps
curl -fsS http://127.0.0.1:8001/api/health/
```

前端源码位于服务器的 `/opt/mhtalk-dev/frontend`，并挂载进 `mhtalk_frontend` 容器。只改页面代码时，Vite 通常会自动热更新；按上面的步骤重启可确保新代码载入。如果改了 `frontend/package.json` 或锁文件，还要在服务器安装新依赖：

```bash
docker exec mhtalk_frontend npm ci
docker restart mhtalk_frontend
```

若后端新增数据模型，先在本地生成并提交 Django migration，再同步代码；不要在生产服务器上临时手工改数据库表。上线前建议备份数据库。不要执行 `docker compose down -v`，它会删除数据库卷。

如果服务器目录本身是 Git 工作区，也可以先将代码提交并推送到 GitHub，再在服务器 `/opt/mhtalk-dev` 执行 `git pull --ff-only`，随后仍按上面的步骤迁移和重启。直接同步本地未提交改动时使用前面的 `rsync` 方式。

#### 正式 HTTPS 服务

正式服务使用 `/opt/mhtalk` 下的 `docker-compose.prod.yml`。代码推送到 GitHub 的 `main` 后，仓库 CI 会在检查通过后调用 `deploy/deploy.sh` 自动构建、迁移、健康检查；也可以 SSH 登录服务器，手动运行：

```bash
ssh root@<正式服务器地址>
cd /opt/mhtalk
bash deploy/deploy.sh
```

正式环境脚本会检查服务健康状态，失败时回滚代码和镜像。生产数据库迁移在容器启动时执行；迁移应保持向前兼容，并在更新前备份数据库。

### 数据库备份与恢复

开发环境手动备份：

```bash
cd /opt/mhtalk
mkdir -p "$HOME/backups"
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' \
  | gzip > "$HOME/backups/mhtalk-$(date +%F-%H%M).sql.gz"
```

恢复前先停止写入，并确认目标数据库。示例会将备份导入当前数据库：

```bash
gzip -dc "$HOME/backups/mhtalk-YYYY-MM-DD-HHMM.sql.gz" \
  | docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" "$POSTGRES_DB"'
```

正式环境可使用 `deploy/backup.sh` 与 `deploy/restore.sh`。建议每天备份数据库、每周备份上传媒体，并将备份复制到另一台机器或对象存储；只放在当前服务器的备份无法防止磁盘或主机故障。

每天凌晨 02:00 执行正式备份示例（按服务器时区修改时间）。脚本保留 7 份日备份、4 份周备份和最多 2 份媒体归档：

```bash
mkdir -p "$HOME/backups"
(crontab -l 2>/dev/null; echo '0 2 * * * cd /opt/mhtalk && bash deploy/backup.sh >> "$HOME/backups/backup.log" 2>&1') | crontab -
crontab -l
```

在 `.env.prod` 配置 `BACKUP_UPLOAD_URL` 或 `BACKUP_REMOTE`，才能将备份异地保存。首次运行后检查日志和远端文件，并定期演练恢复。

## 6. 常见问题

| 现象 | 检查方法 |
|---|---|
| Vite 显示 `ECONNREFUSED` | 检查 `docker compose ps`，确认后端和数据库已启动；Vite 代理目标是 `localhost:8001`。 |
| 8001 返回 `DisallowedHost` | 开发演示 `.env` 使用 `ALLOWED_HOSTS=*`；修改后重启 web 服务。开发设置会读取该变量。 |
| 外网无法访问但服务器本机返回 200 | 同时检查云安全组和操作系统防火墙；两处都需开放相应端口。 |
| 数据库认证失败 | 检查 `POSTGRES_*` 与 `DB_*` 是否一致。已初始化的数据卷不会因修改 `.env` 自动更改 PostgreSQL 用户密码。 |
| WebSocket 连接失败 | 确认 `/ws` 代理可用；正式模式必须经 HTTPS/WSS 和 Caddy。检查浏览器控制台、web 和 redis 日志。 |
| 上传后媒体无法访问 | 开发 Compose 不持久化媒体目录；正式 Compose 使用 `media` volume。重要环境应设置媒体备份或对象存储。 |
| 容器反复重启或被系统杀死 | 查看 `docker compose logs`、`free -h` 和 `docker stats`；降低 `WEB_CONCURRENCY`、数据库连接池或限制并发。 |

## 7. 当前远程演示实例

当前演示栈位于 `/opt/mhtalk-dev`。前端以独立的 `mhtalk_frontend` Node 容器运行，后端、PostgreSQL 和 Redis 由该目录下的 `docker compose` 管理。直接访问地址为 `http://115.120.208.37:5173`；后端健康检查为 `http://115.120.208.37:8001/api/health/`。演示环境的数据库密码和 Django 密钥由服务器单独生成，保存在远端 `.env`，不会写入本仓库。当前演示服务的更新步骤见“5. 日常运维 → 更新代码”。
