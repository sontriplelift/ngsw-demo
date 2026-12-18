This project is a monorepo that contains both BE(chat-server) and FE(chat-ui).
How to run?
chat-server: cd chat-server; .\mvnw.cmd spring-boot:run
chat-ui: 
  dev: cd chat-ui; npx ng serve
  test sw: npx ng build; npx http-server dist/ngsw-demo/browser -p 4211 -c-1
   ng serve --configuration=production