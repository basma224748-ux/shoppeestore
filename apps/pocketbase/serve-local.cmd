@echo off
REM Local development launcher for PocketBase.
REM Run from anywhere: cmd /c "C:\path	opps\pocketbase\serve-local.cmd"
setlocal
set PB_ENCRYPTION_KEY=0123456789abcdef0123456789abcdef
set PIX_WEBHOOK_SECRET=testsecret123
set PIX_ASAAS_API_KEY=test_asaas_mock_key_12345
set PIX_ASAAS_BASE_URL=http://localhost:8199/api/v3
set NODE_ENV=development
"%~dp0pocketbase.exe" serve --http=0.0.0.0:8090 --encryptionEnv=PB_ENCRYPTION_KEY --hooksWatch=false
endlocal
