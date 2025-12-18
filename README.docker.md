# Docker Setup for OAuth2/OIDC Project

This Docker Compose setup provides MySQL database and phpMyAdmin for easy database management.

## Prerequisites

- Docker Desktop installed and running
- Docker Compose installed

## Quick Start

1. **Start the services:**
   ```bash
   docker-compose up -d
   ```

2. **Access phpMyAdmin:**
   - Open your browser and go to: http://localhost:8080
   - Login credentials:
     - **Server:** mysql (or leave empty)
     - **Username:** root
     - **Password:** rootpassword

3. **Connect your backend to the database:**
   - Update your `.env` file in the `backend` directory:
     ```
     DB_HOST=localhost
     DB_USER=oauth2_user
     DB_PASSWORD=oauth2_password
     DB_NAME=oauth2_oidc
     ```
   - If your backend is also running in Docker, use:
     ```
     DB_HOST=mysql
     DB_USER=oauth2_user
     DB_PASSWORD=oauth2_password
     DB_NAME=oauth2_oidc
     ```

## Services

### MySQL Database
- **Container:** oauth2_mysql
- **Port:** 3306 (mapped to host)
- **Database:** oauth2_oidc
- **Root Password:** rootpassword
- **User:** oauth2_user
- **Password:** oauth2_password

### phpMyAdmin
- **Container:** oauth2_phpmyadmin
- **Port:** 8080 (mapped to host)
- **URL:** http://localhost:8080
- **Auto-configured** to connect to MySQL service

## Useful Commands

### Start services
```bash
docker-compose up -d
```

### Stop services
```bash
docker-compose down
```

### Stop and remove volumes (WARNING: This deletes all data!)
```bash
docker-compose down -v
```

### View logs
```bash
docker-compose logs -f
```

### View MySQL logs only
```bash
docker-compose logs -f mysql
```

### View phpMyAdmin logs only
```bash
docker-compose logs -f phpmyadmin
```

### Access MySQL CLI
```bash
docker-compose exec mysql mysql -u root -prootpassword oauth2_oidc
```

## Database Persistence

The MySQL data is stored in a Docker volume named `mysql_data`. This means your data will persist even if you stop or remove the containers.

## Security Notes

⚠️ **Important:** The default passwords in this setup are for development only. For production:
1. Change all passwords
2. Use environment variables or Docker secrets
3. Restrict network access
4. Use SSL/TLS connections

## Troubleshooting

### Port already in use
If port 3306 or 8080 is already in use, you can change them in `docker-compose.yml`:
```yaml
ports:
  - "3307:3306"  # Change 3307 to any available port
```

### Can't connect to database
1. Check if containers are running: `docker-compose ps`
2. Check logs: `docker-compose logs mysql`
3. Ensure your backend `.env` has the correct connection details

### phpMyAdmin shows "Cannot connect to MySQL server"
1. Wait a few seconds for MySQL to fully start
2. Check MySQL logs: `docker-compose logs mysql`
3. Verify the PMA_HOST is set to "mysql" in docker-compose.yml

