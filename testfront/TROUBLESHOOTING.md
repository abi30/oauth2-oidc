# Troubleshooting Connection Issues

## "xhr poll error" or Connection Errors

### Common Causes:

1. **abistream Backend Not Running**
   - Make sure `abistream_back` is running on port 3000
   - Check: `http://localhost:3000/health` should return `{"status":"ok"}`

2. **Redis Not Running**
   - abistream requires Redis to be running
   - Check: `docker ps` should show Redis container running
   - Start Redis: `docker-compose up -d redis`

3. **Wrong URL/Port**
   - Verify abistream is running on `http://localhost:3000`
   - Check the URL in `main.js`: `const ABISTREAM_URL = 'http://localhost:3000';`

4. **CORS Issues**
   - Backend should allow all origins (already configured)
   - Check browser console for CORS errors

5. **Firewall/Network Issues**
   - Ensure no firewall is blocking localhost connections
   - Try accessing `http://localhost:3000/health` directly in browser

### Quick Checks:

```bash
# 1. Check if abistream backend is running
curl http://localhost:3000/health

# 2. Check if Redis is running
docker ps | grep redis

# 3. Check backend logs for errors
# In abistream_back terminal, look for error messages
```

### Step-by-Step Fix:

1. **Start abistream Backend:**
   ```bash
   cd abistream_back
   npm start
   ```
   Should see: `abistream API running on port 3000`

2. **Start Redis (if using Docker):**
   ```bash
   docker-compose up -d redis
   ```

3. **Verify Backend Health:**
   ```bash
   curl http://localhost:3000/health
   ```
   Should return: `{"status":"ok","service":"abistream API",...}`

4. **Try Connecting Again:**
   - Open http://localhost:5001
   - Click "Connect"
   - Check browser console (F12) for detailed error messages

### Browser Console Debugging:

Open browser DevTools (F12) and check:
- **Console tab**: Look for connection errors
- **Network tab**: Check if WebSocket connection is being attempted
- **Application tab**: Check for CORS errors

### If Still Not Working:

1. Check backend terminal for errors
2. Check Redis connection in backend logs
3. Verify Public App ID is correct: `cf74b89f06df303fef7cd2c40087c879`
4. Try restarting all services:
   - Stop abistream backend (Ctrl+C)
   - Restart Redis: `docker-compose restart redis`
   - Start abistream backend again

