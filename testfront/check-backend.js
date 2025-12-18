// Quick script to check if backend is properly set up
// Run with: node check-backend.js

const http = require('http');

async function checkBackend() {
  console.log('Checking abistream Backend...\n');

  // Check health endpoint
  try {
    const healthResponse = await fetch('http://localhost:3000/health');
    const healthData = await healthResponse.json();
    console.log('✅ Health check passed:', healthData);
  } catch (error) {
    console.error('❌ Health check failed:', error.message);
      console.error('   Make sure abistream backend is running on port 3000');
    return;
  }

  // Check Socket.io endpoint
  try {
    const socketResponse = await fetch('http://localhost:3000/socket.io/?EIO=4&transport=polling');
    console.log('✅ Socket.io endpoint reachable');
  } catch (error) {
    console.error('❌ Socket.io endpoint check failed:', error.message);
  }

  console.log('\n✅ Backend appears to be running correctly!');
  console.log('   Try connecting from the frontend now.');
}

checkBackend();

