This project is a monorepo that contains both BE(chat-server) and FE(chat-ui).
How to run?
chat-server: 
  cd chat-server; .\mvnw.cmd spring-boot:run
  powershell
  $env:VAPID_PUBLIC_KEY="...";
  $env:VAPID_PRIVATE_KEY="...";
  .\mvnw.cmd spring-boot:run
chat-ui:
  npx web-push generate-vapid-keys
  dev: cd chat-ui; npx ng serve
  test sw: npx ng build; npx http-server dist/ngsw-demo/browser -p 4211 -c-1
  npx.cmd ng build; npx.cmd http-server dist/ngsw-demo/browser -p 4211 -c-1
   ng serve --configuration=production