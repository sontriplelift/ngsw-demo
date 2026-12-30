# Hướng dẫn: Chat Room học PWA + Service Worker + Push Notification + WebSocket

Angular 22 (`chat-ui/`) + Spring Boot 4.1+ (`chat-server/`, Spring Framework 7, Jackson 3), dùng chung một repo (monorepo).

> **Lưu ý Spring Boot 4:** so với các tài liệu/blog cũ (Boot 3.x), có 3 điểm khác cần nhớ:
> - Tên starter đổi: `spring-boot-starter-webmvc` (thay cho `-web`), H2 console là module riêng `spring-boot-h2console`.
> - Jackson 3: package là `tools.jackson.*` (annotation `@JsonProperty`... vẫn ở `com.fasterxml.jackson.annotation`). Bean là `JsonMapper`, không còn `ObjectMapper` tự cấu hình.
> - springdoc phải dùng dòng 3.x.

## Cách dùng file này

- Làm lần lượt từng step. Mỗi step có các phần: **Mục tiêu**, **Khái niệm**, **Việc cần làm**, **Done khi...** và **Đọc thêm**.
- Code mẫu trong file chỉ là **khung**. Những chỗ ghi `// TODO` là phần bạn tự viết, vì đó chính là phần cần học.
- Làm xong một step thì:
  1. Tự kiểm tra hết checklist "Done khi...".
  2. Commit với message dạng `step N: <mô tả ngắn>`. Một step có thể có nhiều commit.
  3. Nhắn cho Claude: **`review step N`**. Claude sẽ đọc `git log` và `git diff` của step đó, đối chiếu với checklist rồi góp ý.

## Tiến độ

- [ ] Step 0: Chuyển sang monorepo và cài công cụ
- [ ] Step 1: REST API cho message (Spring Boot + JPA + H2)
- [ ] Step 2: WebSocket với STOMP (realtime)
- [ ] Step 3: UI chat (Angular, signals)
- [ ] Step 4: PWA / offline (ngsw dataGroups, IndexedDB, outbox, SwUpdate)
- [ ] Step 5: Push notification (VAPID, SwPush, web-push Java)
- [ ] Step 6: (Tuỳ chọn) Install, badge, test trên điện thoại, deploy

## Bức tranh tổng thể

```
 Trình duyệt (chat-ui)                                   chat-server (:8080)
 ┌──────────────────────────────┐   REST /api/**        ┌──────────────────────────┐
 │ Angular app                  │ ────────────────────► │ MessageController        │
 │  ChatService (RxStomp)       │   STOMP over WS /ws   │ ChatStompController      │──► H2 (JPA)
 │  PushService (SwPush)        │ ◄───────────────────► │ PresenceListener         │
 │  offline-db (Dexie)          │                       │ PushNotificationService  │
 └──────────┬───────────────────┘                       └────────────┬─────────────┘
            │ đăng ký                                                │ web-push (VAPID)
 ┌──────────▼───────────────────┐   push message        ┌────────────▼─────────────┐
 │ Service Worker               │ ◄──────────────────── │ Push Service của browser │
 │  custom-sw.js + ngsw-worker  │                       │ (FCM / Mozilla / Apple)  │
 └──────────────────────────────┘                       └──────────────────────────┘
```

- **App đang mở:** tin nhắn đi qua WebSocket.
- **App đã đóng:** server gửi Web Push và Service Worker hiển thị notification.
- **Offline:** Service Worker trả app shell và API từ cache. Tin gửi lúc offline nằm trong IndexedDB và được gửi lại khi có mạng.

## Công cụ (miễn phí)

| Công cụ | Dùng để |
|---|---|
| Node.js LTS + npm | Chạy Angular CLI |
| Eclipse Temurin JDK 21 | Chạy Spring Boot |
| IntelliJ IDEA Community, hoặc VS Code + *Extension Pack for Java* + *Spring Boot Extension Pack* | IDE cho BE |
| start.spring.io | Tạo project Spring Boot |
| Chrome DevTools, tab **Application** | Xem Service Worker, Manifest, IndexedDB, Cache Storage, giả lập Push và Offline |
| Postman | Test REST và WebSocket |
| Swagger UI (springdoc) | Test REST ngay trên trình duyệt |
| `http-server` (`npx http-server`) | Serve bản build Angular để test Service Worker |
| Cloudflare Tunnel (`cloudflared`) hoặc ngrok | Có HTTPS để test trên điện thoại (step 6) |

---

## Step 0: Chuyển sang monorepo và cài công cụ

**Mục tiêu:** repo `ngsw-demo` có 2 thư mục cùng cấp là `chat-ui/` (Angular hiện tại) và `chat-server/` (Spring Boot mới). Cả hai đều chạy được.

**Khái niệm:** monorepo; vì sao không commit `node_modules`/`dist`/`target` (đó là đồ sinh ra từ code, chạy lại là có); `git mv` giữ được lịch sử file.

### Việc cần làm

Các lệnh dưới đây chạy bằng PowerShell, ở thư mục gốc `ngsw-demo`.

1. Commit phần đang dở (sửa đường dẫn asset `custom-sw.js` trong `angular.json`):
   ```powershell
   git add -A; git commit -m "fix custom-sw.js asset path"
   ```
2. Xoá các thư mục build và cache (chạy `npm install` lại là có):
   ```powershell
   Remove-Item -Recurse -Force node_modules, dist, .angular
   ```
3. Chuyển code Angular vào `chat-ui/`:
   ```powershell
   mkdir chat-ui
   git mv src public angular.json package.json package-lock.json tsconfig.json tsconfig.app.json tsconfig.spec.json ngsw-config.json README.md .gitignore chat-ui/
   git mv guide.txt docs/
   ```
   `.editorconfig`, `.prettierrc` và `.vscode/` giữ ở gốc, dùng chung cho cả hai project.
4. Tạo `.gitignore` ở gốc, chỉ chứa phần dùng chung. Phần riêng của từng project nằm trong `.gitignore` của project đó.
   ```gitignore
   # OS
   .DS_Store
   Thumbs.db

   # IDE
   .idea/
   *.iml
   .vscode/*
   !.vscode/settings.json
   !.vscode/tasks.json
   !.vscode/launch.json
   !.vscode/extensions.json
   ```
5. Sửa `.vscode/tasks.json`: thêm `"path": "chat-ui"` và `"label"` vào **cả 2** task npm. Giữ label cũ thì `preLaunchTask` trong `launch.json` vẫn khớp.
   ```jsonc
   {
     "type": "npm",
     "script": "start",
     "path": "chat-ui",
     "label": "npm: start",
     // ...phần còn lại giữ nguyên
   }
   ```
6. Kiểm tra FE vẫn chạy:
   ```powershell
   cd chat-ui; npm install; npx ng build; cd ..
   ```
   Thư mục output giờ là `chat-ui/dist/ngsw-demo/browser/`.
7. Tạo backend tại https://start.spring.io:
   - Project: **Maven**. Language: **Java**. Spring Boot: **4.1.x trở lên** (bản ổn định mới nhất). Java: **21**. Packaging: Jar.
   - Group `com.example`, Artifact `chat-server`, Package name `com.example.chat`.
   - Dependencies: **Spring Web**, **WebSocket**, **Spring Data JPA**, **H2 Database**, **Validation**, **Lombok**, **Spring Boot DevTools**.
   - Bấm Generate, rồi giải nén vào gốc repo để có thư mục `ngsw-demo/chat-server/`.
   - **Không** chạy `git init` trong `chat-server/`, vì repo gốc đã quản lý thư mục này.
8. Chạy thử BE:
   ```powershell
   cd chat-server; .\mvnw.cmd spring-boot:run
   ```
   Thấy log `Started ChatServerApplication` là được (port mặc định lúc này là 8080). Dừng bằng Ctrl+C.
9. Viết `README.md` ở gốc, mô tả ngắn 2 project và cách chạy từng cái. Rồi commit:
   ```powershell
   git add -A; git commit -m "step 0: restructure monorepo (chat-ui + chat-server)"
   ```

### Done khi...
- [ ] `.vscode/` nằm ở **gốc repo** (không phải trong `chat-ui/`), vì VS Code chỉ đọc `.vscode/` của thư mục đang mở. Cả 2 task `start` và `test` trong `tasks.json` đều có `"path": "chat-ui"` và `"label"`.
- [ ] `git status` sạch. `git log --follow chat-ui/src/app/app.ts` vẫn thấy được các commit cũ.
- [ ] Không có `node_modules/`, `dist/`, `.angular/`, `target/` nào bị commit.
- [ ] `npx ng build` trong `chat-ui/` chạy thành công.
- [ ] `.\mvnw.cmd spring-boot:run` trong `chat-server/` khởi động được.
- [ ] F5 "ng serve" trong VS Code vẫn chạy (nhờ task đã thêm `path`).

### Đọc thêm
- Spring Boot quickstart: https://spring.io/quickstart

---

## Step 1: REST API cho message

**Mục tiêu:** BE có API để lưu và đọc tin nhắn theo phòng, chạy ở port **8080**, test được bằng Swagger.

> **Quy ước port của project này:** BE `8080`. `ng serve` ở `4200` (gọi BE qua proxy). Bản build chạy bằng `http-server` ở `4211` (gọi thẳng BE nên cần CORS). Port `8081` không dùng vì trên máy này đã bị một tiến trình khác chiếm. Nếu máy bạn cũng bị trùng port, đổi số port ở cả 4 nơi: `application.yaml`, `proxy.conf.json`, `environment.ts`, `ngsw-config.json`.

**Khái niệm:**
- Các tầng Controller → Service → Repository. Entity khác DTO thế nào (dùng `record` cho DTO).
- Bean Validation. JPA `ddl-auto`.
- **Idempotency:** dùng `clientId` (UUID do client tạo) để gửi lại cùng một tin cũng không bị lưu trùng. Step 4 cần cái này.
- CORS.

### Việc cần làm (chat-server)

1. Đổi `application.properties` thành `application.yml`:
   ```yaml
   server:
     port: 8080
   spring:
     datasource:
       url: jdbc:h2:file:./data/chatdb
       username: sa
       password:
     jpa:
       hibernate:
         ddl-auto: update
       open-in-view: false
     h2:
       console:
         enabled: true
         path: /h2-console
   ```
   Thêm `data/` vào `chat-server/.gitignore`.
2. Thêm springdoc vào `pom.xml`. Boot 4 dùng dòng **3.x** (dòng 2.x chỉ dành cho Boot 3, chạy trên Boot 4 sẽ lỗi):
   ```xml
   <dependency>
     <groupId>org.springdoc</groupId>
     <artifactId>springdoc-openapi-starter-webmvc-ui</artifactId>
     <version>3.3.0</version>
   </dependency>
   ```
   Bản 3.3.0 được build với Boot 4.2.0. Nếu bạn đang dùng Boot 4.1.x mà app báo `NoSuchMethodError`/`ClassNotFoundException` khi khởi động, thì hạ springdoc xuống bản 3.x cũ hơn, hoặc nâng Boot lên 4.2.x. Swagger UI ở `/swagger-ui.html`.
3. Tạo package `com.example.chat.message` gồm:
   - `Message` (entity): `id` (Long, auto), `roomId`, `sender`, `content`, `createdAt` (Instant), `clientId` (unique).
   - `MessageRepository extends JpaRepository<Message, Long>`. Gợi ý method: `findTop50ByRoomIdOrderByCreatedAtDesc`, `findByClientId`.
   - `SendMessageRequest` (record, có validation) và `MessageDto` (record).
   - `MessageService`:
     ```java
     public MessageDto send(String roomId, SendMessageRequest req) {
       // TODO: nếu clientId đã tồn tại -> trả về message cũ (idempotent)
       // TODO: tạo Message, set createdAt = Instant.now(), save, map sang DTO
     }
     public List<MessageDto> history(String roomId) { /* TODO: 50 tin gần nhất, sắp xếp tăng dần theo thời gian */ }
     ```
   - `MessageController`:
     - `GET /api/rooms/{roomId}/messages` → `List<MessageDto>`
     - `POST /api/rooms/{roomId}/messages` (body `@Valid SendMessageRequest`) → `MessageDto`
4. Tạo `config/CorsConfig.java` (implements `WebMvcConfigurer`): cho phép `/api/**` từ `http://localhost:4200` và `http://localhost:4211`.
   - `ng serve` đi qua proxy (step 2) nên không cần CORS.
   - Bản build serve bằng `http-server` ở `:4211` thì **cần** CORS.

### Done khi...
- [ ] http://localhost:8080/swagger-ui.html hiện ra 2 API.
- [ ] POST một tin, rồi GET lại thấy tin đó.
- [ ] POST 2 lần với cùng `clientId` thì chỉ có 1 bản ghi (kiểm tra trong `/h2-console`, JDBC URL `jdbc:h2:file:./data/chatdb`).
- [ ] Gửi `content` rỗng thì nhận lỗi 400.
- [ ] Restart server, dữ liệu vẫn còn (vì dùng H2 file).

### Đọc thêm
- Spring Data JPA, query methods: https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html
- Validation: https://docs.spring.io/spring-framework/reference/core/validation/beanvalidation.html

---

## Step 2: WebSocket với STOMP

**Mục tiêu:** khi một client gửi tin, mọi client đang xem phòng đó nhận được ngay, không cần reload.

**Khái niệm:**
- WebSocket khác HTTP polling thế nào.
- **STOMP:** một giao thức nhắn tin chạy trên WebSocket, gồm các frame CONNECT, SUBSCRIBE, SEND, MESSAGE.
- Pub/sub. Spring phân biệt *application destination* (`/app/...`, đi vào controller) với *broker destination* (`/topic/...`, broadcast tới các subscriber).
- Dev proxy của Angular.

Luồng một tin nhắn:
```
client SEND /app/rooms/general/send ─► @MessageMapping ─► MessageService.send ─► convertAndSend("/topic/rooms/general")
                                                                               ─► mọi client SUBSCRIBE /topic/rooms/general
```

### Việc cần làm (chat-server)

1. `config/WebSocketConfig.java`. Phần này là cấu hình chuẩn, chép được:
   ```java
   @Configuration
   @EnableWebSocketMessageBroker
   public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {
     @Override
     public void registerStompEndpoints(StompEndpointRegistry registry) {
       registry.addEndpoint("/ws").setAllowedOriginPatterns("http://localhost:*");
     }
     @Override
     public void configureMessageBroker(MessageBrokerRegistry registry) {
       registry.setApplicationDestinationPrefixes("/app");
       // /topic: broadcast cho cả phòng; /queue: tin riêng cho từng client (dùng cho @SendToUser)
       registry.enableSimpleBroker("/topic", "/queue");
     }
   }
   ```
   Nếu thiếu `"/queue"`, mọi tin gửi tới `/user/queue/...` sẽ bị broker **bỏ qua mà không báo lỗi gì**.
2. `message/ChatStompController.java`:
   ```java
   @MessageMapping("/rooms/{roomId}/send")
   public void send(@DestinationVariable String roomId, @Payload @Valid SendMessageRequest req) {
     // TODO: gọi MessageService.send
   }
   ```
3. Chuyển phần broadcast vào `MessageService.send` (dùng `SimpMessagingTemplate.convertAndSend("/topic/rooms/" + roomId, dto)`). Như vậy tin gửi qua REST hay qua STOMP đều được broadcast.

   **Câu hỏi để tự suy nghĩ:** nếu `clientId` bị trùng thì có nên broadcast lại không?
4. Trả lỗi về cho đúng client đã gửi. Khi `@Valid` thất bại, mặc định Spring chỉ ghi log. Thêm vào `ChatStompController`:
   ```java
   @MessageExceptionHandler(MethodArgumentNotValidException.class)
   @SendToUser("/queue/errors")
   public WebSocketErrorResponse handleValidation(MethodArgumentNotValidException ex) {
     // TODO: lấy message từ ex.getBindingResult()
   }

   @MessageExceptionHandler
   @SendToUser("/queue/errors")
   public WebSocketErrorResponse handleOther(Exception ex) {
     // TODO: log ex, trả về lỗi chung "lỗi hệ thống"
   }
   ```
   - Import `org.springframework.messaging.handler.annotation.support.MethodArgumentNotValidException`. Đây là **class khác** với class cùng tên của Spring MVC.
   - Không cần đăng nhập: khi không có user, `@SendToUser` dùng session id của kết nối WebSocket để gửi về đúng tab đã gửi tin.
   - Trong tab Network vẫn thấy frame `SEND` với `content` rỗng là bình thường. Đó là frame client gửi đi, còn validation chạy ở server. Lỗi sẽ quay về thành một frame `MESSAGE` với `destination:/user/queue/errors`.

### Việc cần làm (chat-ui)

1. Cài thư viện:
   ```powershell
   npm i @stomp/rx-stomp
   ```
2. Tạo `chat-ui/proxy.conf.json`:
   ```json
   {
     "/api": { "target": "http://localhost:8080", "secure": false },
     "/ws":  { "target": "http://localhost:8080", "secure": false, "ws": true }
   }
   ```
   Trong `angular.json`, ở `architect.serve`, thêm `"options"` **cùng cấp** với `"configurations"` (không phải bên trong nó):
   ```json
   "serve": {
     "builder": "@angular/build:dev-server",
     "options": { "proxyConfig": "proxy.conf.json" },
     "configurations": { ... }
   }
   ```
   Proxy config chỉ được đọc lúc `ng serve` khởi động. Sửa `angular.json` hoặc `proxy.conf.json` xong phải **dừng và chạy lại `ng serve`**.

   Luồng proxy khi chạy `ng serve` (port 4200):
   ```
   Trình duyệt ──► localhost:4200 (ng serve / Vite)
                     ├─ /api/**  ─► chuyển tiếp HTTP tới localhost:8080
                     ├─ /ws      ─► "ws": true: chuyển tiếp bước Upgrade và giữ đường ống 2 chiều tới :8080/ws
                     └─ còn lại  ─► trả file Angular (index.html, main.js, ...)
   ```
   - Trình duyệt chỉ nói chuyện với 4200, nên mọi request là cùng origin và **không cần CORS**.
   - Proxy chỉ có trong `ng serve`. Bản build chạy bằng `http-server` (4211) không có proxy, nên phải gọi thẳng 8080 và **cần CORS**. Đó là lý do có 2 file environment.
3. Cấu hình URL của BE theo môi trường. Chạy `npx ng g environments`, rồi:
   - `environment.development.ts` (dùng khi `ng serve`, đi qua proxy):
     ```ts
     export const environment = {
       apiBase: '',
       wsUrl: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`,
     };
     ```
     `location.host` là host kèm port của trang đang mở. Nhờ vậy, dù `ng serve` chạy ở port nào, WebSocket vẫn đi về đúng dev server đó. Nếu ghi cứng `ws://localhost:4200/ws` mà `ng serve` lại chạy ở port khác thì sẽ báo `WebSocket connection failed`.
   - `environment.ts` (bản build, gọi thẳng BE): `apiBase: 'http://localhost:8080'` và `wsUrl: 'ws://localhost:8080/ws'`.
4. Thêm `provideHttpClient(withFetch())` vào `app.config.ts`.
5. Tạo `src/app/core/chat.service.ts`:
   ```ts
   @Injectable({ providedIn: 'root' })
   export class ChatService {
     private http = inject(HttpClient);
     private rxStomp = new RxStomp();
     readonly connected$ = this.rxStomp.connected$;

     constructor() {
       this.rxStomp.configure({ brokerURL: environment.wsUrl, reconnectDelay: 3000 });
       this.rxStomp.activate();
     }
     history(roomId: string): Observable<MessageDto[]> { /* TODO: GET `${environment.apiBase}/api/rooms/${roomId}/messages` */ }
     watch(roomId: string): Observable<MessageDto> { /* TODO: rxStomp.watch('/topic/rooms/' + roomId) + JSON.parse(body) */ }
     send(roomId: string, req: SendMessageRequest): void { /* TODO: rxStomp.publish({ destination: '/app/rooms/' + roomId + '/send', body: JSON.stringify(req) }) */ }
     errors(): Observable<WebSocketError> { /* TODO: rxStomp.watch('/user/queue/errors') + JSON.parse(body) */ }
   }
   ```
   Để test nhanh, gọi tạm service này trong `App` và hiển thị hoặc `console.log` kết quả. UI hoàn chỉnh làm ở step 3. Hai điểm cần làm ngay từ bây giờ:
   - **Tải lịch sử mỗi lần kết nối**, không chỉ một lần lúc khởi động. Nếu BE đang tắt khi trang load, request lịch sử thất bại và không được gọi lại.
     ```ts
     this.chatService.connected$.pipe(
       switchMap(() => this.chatService.history(roomId)),
       takeUntilDestroyed(this.destroyRef),
     ).subscribe(history => /* TODO: gộp vào danh sách */);
     ```
   - **Gộp và bỏ trùng theo `clientId`.** Cùng một tin có thể đến từ cả `history` lẫn `watch`. Viết một hàm `merge(list, incoming)` dùng chung cho cả hai luồng, rồi sắp xếp theo `createdAt`. Template dùng `track item.clientId`, nên nếu có tin trùng Angular sẽ báo lỗi `NG0955`.

### Done khi...
- [ ] Chạy `ng serve`, mở 2 tab. Gọi `send` ở tab A thì tab B log ra tin nhắn.
- [ ] DevTools → Network → WS → `/ws` → tab Messages thấy các frame `CONNECT`, `SUBSCRIBE`, `SEND`, `MESSAGE`.
- [ ] Tab Network chỉ thấy request tới `localhost:4200/api/...` và `ws://localhost:4200/ws`, không có request nào gọi thẳng `:8080`. Đây là dấu hiệu proxy đang chạy.
- [ ] Tắt BE rồi bật lại, client tự reconnect (nhờ `reconnectDelay`) **và hiện lại lịch sử**. Kể cả khi refresh trang lúc BE đang tắt.
- [ ] Không có tin nào bị trùng, kể cả sau khi reconnect.
- [ ] Gửi `content` rỗng (tạm bỏ kiểm tra ở FE để thử): DB không có bản ghi mới, và client nhận được lỗi qua `/user/queue/errors`.
- [ ] (Thêm) Test bằng Postman WebSocket: kết nối `ws://localhost:8080/ws` và tự gõ frame STOMP.

### Đọc thêm
- Spring STOMP: https://docs.spring.io/spring-framework/reference/web/websocket/stomp.html
- Guide chính thức: https://spring.io/guides/gs/messaging-stomp-websocket
- rx-stomp: https://stomp-js.github.io/guide/rx-stomp/rx-stomp-with-angular.html
- Angular dev proxy: https://angular.dev/tools/cli/serve#proxying-to-a-backend-server

---

## Step 3: UI chat

**Mục tiêu:** có giao diện chọn phòng và màn hình chat dùng được thật.

**Khái niệm:**
- Standalone component, routing, `withComponentInputBinding()` (route param thành `input()`).
- **Signals:** `signal`, `computed`, `effect`.
- App này **zoneless** (không có `zone.js`). Dữ liệu nhận từ WebSocket phải được ghi vào signal thì UI mới cập nhật.
- Cleanup subscription bằng `takeUntilDestroyed`.

### Việc cần làm (chat-ui)

1. Routes trong `app.routes.ts`:
   - `''` chuyển hướng sang `rooms`.
   - `rooms` dùng `RoomsPage`: danh sách phòng cố định, ví dụ `general`, `random`, `tech`.
   - `rooms/:id` dùng `ChatPage`.

   Trong `app.config.ts`, thêm `provideRouter(routes, withComponentInputBinding())`.
2. Tạo component: `npx ng g c pages/rooms` và `npx ng g c pages/chat`.
3. Tên người dùng: lần đầu vào thì hỏi tên, lưu vào `sessionStorage`. Tạo `core/user.service.ts` để giữ tên này trong một signal, khởi tạo bằng `signal(sessionStorage.getItem('username') ?? '')`. Khi chưa có tên thì không cho gửi tin, vì BE sẽ trả lỗi `sender` rỗng.
   > **Vì sao `sessionStorage` mà không dùng `localStorage`?** `localStorage` dùng chung cho mọi tab cùng origin, nên 2 tab sẽ thành cùng một user. `sessionStorage` riêng cho từng tab, vẫn còn khi reload và mất khi đóng tab. Như vậy mỗi tab giữ được tên riêng và reload không mất tên.
   > Khi test 2 user, mở tab mới rồi gõ URL. Đừng dùng "Duplicate tab", vì Chrome chép luôn `sessionStorage` sang tab mới.
4. `ChatPage`:
   ```ts
   id = input.required<string>();                 // lấy từ route param :id
   messages = signal<MessageDto[]>([]);
   // TODO: khi id thay đổi -> load history, rồi subscribe watch(id) và append vào messages
   // TODO: dedupe theo id/clientId (tin mình gửi sẽ quay về qua topic)
   // TODO: form gửi tin: tạo clientId = crypto.randomUUID()
   // TODO: tự cuộn xuống cuối khi có tin mới; tin của mình hiển thị khác màu
   ```
5. Hiện trạng thái kết nối (online/offline) lấy từ `connectionState$`, **không lấy từ `connected$`**. `connected$` của rx-stomp chỉ phát ra khi trạng thái là `OPEN` (nó là `connectionState$.pipe(filter(s => s === OPEN))`), nên không bao giờ báo được Offline. `connected$` chỉ dùng để kích hoạt tải lại lịch sử.
   ```ts
   isConnected = toSignal(
     this.chatService.state$.pipe(map(s => s === RxStompState.OPEN)),  // state$ = rxStomp.connectionState$
     { initialValue: false },
   );
   ```
6. (Tuỳ chọn) Có thể dùng Angular Material hoặc tự viết SCSS đơn giản. Không cần đẹp, cần dùng được.

### Done khi...
- [ ] Chuyển qua lại giữa các phòng không bị lẫn tin, và không bị subscribe trùng (mỗi tin chỉ hiện 1 lần).
- [ ] 2 tab với 2 tên khác nhau chat realtime được với nhau.
- [ ] Reload trang vẫn thấy lịch sử và vẫn giữ tên của tab đó.
- [ ] Đang Online, tắt BE thì chuyển sang Offline **mà không cần reload**. Bật lại BE thì tự về Online.

### Đọc thêm
- Signals: https://angular.dev/guide/signals
- Routing, input binding: https://angular.dev/guide/routing/common-router-tasks#getting-route-information
- Zoneless: https://angular.dev/guide/zoneless

---

## Step 4: PWA / offline

**Mục tiêu:**
- Mất mạng vẫn mở được app và xem lịch sử.
- Tin gửi khi offline được xếp hàng và tự gửi khi có mạng lại.
- Khi có bản build mới, app báo cho người dùng.

**Khái niệm:**
- Vòng đời Service Worker: install → activate → fetch.
- App shell. `assetGroups` khác `dataGroups` thế nào. Chiến lược cache `freshness` (network-first) và `performance` (cache-first).
- IndexedDB.
- **Outbox pattern.**
- Background Sync API.
- `SwUpdate`.

> Service Worker **chỉ chạy ở bản build production**, vì `isDevMode()` = true khi chạy `ng serve`. Cách test:
> ```powershell
> cd chat-ui; npx ng build; npx http-server dist/ngsw-demo/browser -p 4211 -c-1
> ```
> Rồi mở http://localhost:4211. Muốn reset thì vào DevTools → Application → Storage → **Clear site data**.

### Việc cần làm (chat-ui)

1. Cache API trong `ngsw-config.json`. Thêm khối sau, cùng cấp với `assetGroups`:
   ```json
   "dataGroups": [
     {
       "name": "api-messages",
       "urls": ["/api/**", "http://localhost:8080/api/**"],
       "cacheConfig": { "strategy": "freshness", "maxSize": 100, "maxAge": "1d", "timeout": "3s" }
     }
   ]
   ```
   **Câu hỏi:** vì sao tin nhắn chat nên dùng `freshness` chứ không dùng `performance`?
2. Lưu trữ cục bộ bằng IndexedDB:
   - `npm i dexie`
   - Tạo `core/offline-db.ts` với 2 bảng:
     - `messages`: tin đã nhận, index theo `roomId`, `createdAt`.
     - `outbox`: tin chưa gửi được, key là `clientId`.

   Khi nhận tin thì ghi vào `messages`. Khi mở phòng thì đọc từ IndexedDB trước, sau đó mới gọi API.
3. Luồng gửi tin (outbox):
   ```
   gửi tin ─► hiện ngay với trạng thái "đang gửi"
          ─► đang connected?  có  ─► publish qua STOMP
                              không ─► put vào outbox
   connected$ = true  hoặc  window 'online'  ─► flush outbox: POST REST từng tin ─► xoá khỏi outbox
   ```
   Nhờ `clientId` mà BE không lưu trùng, kể cả khi một tin bị gửi 2 lần.
4. (Nâng cao, chỉ có trên Chrome/Edge) Background Sync trong `src/custom-sw.js`:
   - Ở app: `(await navigator.serviceWorker.ready).sync?.register('outbox-sync')`.
   - Trong SW: `self.addEventListener('sync', e => { if (e.tag === 'outbox-sync') e.waitUntil(flushOutbox()); })`.
   - `flushOutbox()` đọc IndexedDB bằng API gốc (`indexedDB.open('chat-db')`, vì trong SW không có Dexie) rồi POST từng tin.
   - Thay đoạn `background-sync` mẫu đang có trong file bằng code thật này.
   - Cách test: DevTools → Application → Service Workers → Sync, gõ tag `outbox-sync`.
5. Báo khi có bản mới: tạo `core/update.service.ts`. Lắng nghe `SwUpdate.versionUpdates`; khi có event `VERSION_READY` thì hiện banner "Có phiên bản mới". Bấm vào banner thì `document.location.reload()`. Xử lý thêm `SwUpdate.unrecoverable`.

### Done khi...
- [ ] DevTools → Application → Service Workers: `custom-sw.js` ở trạng thái **activated**.
- [ ] Cache Storage có các cache `ngsw:...` chứa app shell và `/api/...`.
- [ ] Bật **Offline** (tab Network) rồi reload: app vẫn mở và thấy lịch sử phòng.
- [ ] Gửi 2 tin khi offline thì thấy chúng nằm trong IndexedDB → outbox. Tắt Offline thì tin tự gửi đi, tab khác nhận được, DB không có bản trùng.
- [ ] Sửa một đoạn text trong UI rồi `ng build` lại: tab đang mở hiện banner cập nhật.

### Đọc thêm
- Angular SW: https://angular.dev/ecosystem/service-workers
- `ngsw-config.json`: https://angular.dev/ecosystem/service-workers/config
- SwUpdate: https://angular.dev/ecosystem/service-workers/communications
- web.dev Learn PWA: https://web.dev/learn/pwa
- Dexie: https://dexie.org/docs/Tutorial/Getting-started
- Background Sync: https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API

---

## Step 5: Push notification

**Mục tiêu:** user đã đóng tab mà phòng có tin mới thì user vẫn nhận được notification của hệ điều hành. Click vào notification thì mở đúng phòng.

Step này có nhiều mảnh (trình duyệt, Push Service của Google/Microsoft, BE, SW). Vì vậy nó được chia thành **7 phần nhỏ, mỗi phần có cách kiểm tra riêng**. Làm xong phần nào thì kiểm tra phần đó rồi mới sang phần sau. Nếu làm hết rồi mới chạy thử thì rất khó biết lỗi nằm ở đâu.

### 5.0 Hiểu luồng trước khi code

**Ba bên tham gia:**
- **Trình duyệt:** SW (`ngsw-worker.js`) và app Angular.
- **Push Service:** server của hãng trình duyệt, ví dụ `fcm.googleapis.com` cho Chrome hay `*.notify.windows.com` cho Edge. Bạn không tự dựng server này. Nó miễn phí và trình duyệt chọn sẵn.
- **BE của bạn:** lưu "địa chỉ nhận push" của từng user, và gửi push khi có tin mới.

**Luồng 1: đăng ký nhận push (làm một lần, khi user bấm "Bật thông báo")**
```
App ──GET /api/push/public-key──────────────────────────► BE   (lấy VAPID public key)
App ──swPush.requestSubscription({serverPublicKey})──► Trình duyệt hỏi quyền
                                                        └─► Push Service cấp một "subscription":
                                                            { endpoint: "https://fcm.googleapis.com/...",
                                                              keys: { p256dh, auth } }
App ──POST /api/push/subscriptions {username, endpoint, keys}──► BE lưu vào bảng push_subscription
```

**Luồng 2: gửi push (mỗi khi có tin mới)**
```
B gửi tin ─► BE lưu DB, broadcast WebSocket
         └─► (chạy nền) chọn các subscription có username ≠ B và user đó đang OFFLINE
              └─► với từng subscription: mã hoá payload bằng keys, ký bằng VAPID private key,
                  POST tới endpoint ─► Push Service ─► trình duyệt của A thức SW dậy
                                                      └─► ngsw-worker.js hiển thị notification
A click notification ─► ngsw-worker.js đọc onActionClick ─► mở /rooms/<id>
```

**Các khái niệm:**
- **VAPID** là cặp khoá của *server bạn*.
  - Public key đưa cho trình duyệt lúc đăng ký.
  - Private key dùng để ký mỗi lần gửi.
  - Push Service chỉ chấp nhận push được ký bằng đúng private key ứng với public key mà subscription đã dùng.
  - Đổi cặp key thì mọi subscription cũ đều hỏng (lỗi 403), phải đăng ký lại.
- **Subscription** là "địa chỉ nhận push" của **một trình duyệt** (đúng hơn: một SW registration, tức một origin trong một browser profile).
  - `endpoint` là URL để POST tới.
  - `p256dh` và `auth` là khoá để mã hoá payload. Push Service chỉ chuyển tiếp nên không đọc được nội dung.
- **404/410** từ Push Service nghĩa là subscription đã chết, ví dụ user đã thu hồi quyền hoặc xoá dữ liệu site. Khi gặp mã này thì xoá subscription khỏi DB.
- **Subscription gắn với trình duyệt, không gắn với tab.** Nếu 2 tab cùng một trình duyệt dùng 2 tên khác nhau thì vẫn chỉ có **một** subscription. Tab nào đăng ký sau sẽ ghi đè username.

> **Cách test của step này: dùng 2 trình duyệt khác nhau**, ví dụ Chrome cho `alice` và Edge cho `bob`. Không test bằng 2 tab (lý do ở trên). Cũng không dùng cửa sổ ẩn danh, vì Chrome ẩn danh tự chặn notification.
>
> **Push chỉ chạy ở bản build production** (cổng 4211), vì SW tắt khi `ng serve`:
> ```powershell
> cd chat-ui; npx ng build; npx http-server dist/ngsw-demo/browser -p 4211 -c-1
> ```
> Mỗi lần sửa FE thì build lại. Nếu tab cũ vẫn chạy SW cũ: DevTools → Application → Service Workers → tick **Update on reload** rồi reload.
>
> **Windows:** vào Settings → System → Notifications, kiểm tra Chrome/Edge đang được phép hiện thông báo, và **Do not disturb** đang tắt. Đây là lý do số 1 khiến "push gửi thành công mà không thấy gì".

---

### 5.1 (chat-ui) Dọn `custom-sw.js` và thử hiện notification bằng DevTools

Phần này chưa cần BE. Mục đích là chắc chắn SW hiện được notification và click vào thì mở đúng trang.

1. Sửa `src/custom-sw.js` để **chỉ còn một dòng**:
   ```js
   importScripts('./ngsw-worker.js');
   ```
   Vì sao xoá các handler cũ:
   - `push`: `ngsw-worker.js` đã tự hiện notification khi payload có key `notification`. Để thêm handler này thì mỗi push hiện **2** notification.
   - `notificationclick`: `ngsw-worker.js` đã xử lý click qua `onActionClick`. Handler tự viết đọc `data.url` sẽ mở thêm cửa sổ, hoặc lỗi khi `data.url` không có.
   - `sync`: đoạn mẫu gọi `example.com`, không dùng tới.
2. (Tuỳ chọn) Xoá hàm `showNotification()` thử nghiệm trong `app.ts`. Nó trỏ tới `/assets/icons/...`, một đường dẫn không tồn tại.
3. Build và chạy ở cổng 4211 (xem lệnh ở trên). Mở http://localhost:4211.
4. Cho phép notification: mở Console và gõ `await Notification.requestPermission()`. Kết quả phải là `"granted"`. Phần 5.4 sẽ có nút để làm việc này. Hiện tại làm tay để test.
5. DevTools → Application → Service Workers → ô **Push**. Dán payload sau rồi bấm **Push**:
   ```json
   {"notification":{"title":"#general · bob","body":"Xin chào!","icon":"/icons/icon-192x192.png","data":{"onActionClick":{"default":{"operation":"navigateLastFocusedOrOpen","url":"/rooms/general"}}}}}
   ```

**Payload này là format mà Angular SW hiểu:**
- Key `notification` chứa các option của [Notification API](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/showNotification): `title`, `body`, `icon`, `tag`...
- `data.onActionClick.default` là việc cần làm khi click vào thân notification.
  - `navigateLastFocusedOrOpen`: nếu đang có tab của app thì focus tab đó rồi chuyển tới `url`, không có thì mở tab mới.
  - Các operation khác: `openWindow`, `focusLastFocusedOrOpen`, `sendRequest`.

**Kiểm tra 5.1:**
- [ ] Bấm Push thì hiện **đúng 1** notification.
- [ ] Click vào notification thì app mở `/rooms/general`.

---

### 5.2 (chat-server) VAPID keys, cấu hình, `GET /api/push/public-key`

1. Tạo VAPID keys. Chỉ tạo **một lần**:
   ```powershell
   cd chat-ui
   npx web-push generate-vapid-keys
   ```
   Lệnh này chạy ở `chat-ui` chỉ vì đó là nơi có Node. Nó chỉ in ra 2 chuỗi và không sửa file nào. **Chạy xong thì bạn dán 2 chuỗi đó vào cấu hình của `chat-server`.**
   - **Public key:** BE trả cho FE qua `GET /api/push/public-key`. FE dùng nó để đăng ký push.
   - **Private key:** chỉ nằm ở BE, dùng để ký khi gửi push. Tuyệt đối không đưa vào `chat-ui`.
2. **Không commit private key.** Trong `chat-server/src/main/resources/application.yaml` (file này được commit) chỉ viết chỗ trống, đọc giá trị từ biến môi trường:
   ```yaml
   vapid:
     public-key: ${VAPID_PUBLIC_KEY}
     private-key: ${VAPID_PRIVATE_KEY}
     subject: mailto:you@example.com
   ```
   Rồi chọn **một** trong hai cách để đưa key thật vào:
   - **Cách A, biến môi trường.** Đặt `VAPID_PUBLIC_KEY` và `VAPID_PRIVATE_KEY` trước khi chạy, ví dụ trong PowerShell: `$env:VAPID_PRIVATE_KEY="..."; .\mvnw.cmd spring-boot:run`. Nếu chạy bằng IDE thì khai báo trong cấu hình Run.
   - **Cách B, file local.** Tạo `chat-server/src/main/resources/application-local.yml` chứa key thật (cùng cấu trúc `vapid:` như trên nhưng điền giá trị trực tiếp), thêm `application-local.yml` vào `chat-server/.gitignore`, rồi chạy với profile `local`: `.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=local"`.

   Kiểm tra bằng `git status` trước khi commit: file chứa key không được xuất hiện.

   `subject` là email liên hệ (dạng `mailto:`) gửi kèm cho Push Service. Với demo thì dùng email giả cũng được.
3. Đọc config bằng `record`:
   ```java
   @ConfigurationProperties(prefix = "vapid")
   public record VapidProperties(String publicKey, String privateKey, String subject) {}
   ```
   Trên class `@SpringBootApplication` cần có `@ConfigurationPropertiesScan`. Spring tự map `public-key` sang `publicKey`.
4. Tạo package `com.example.chat.push` và một `PushController` với endpoint đầu tiên:
   ```java
   public record PublicKeyResponse(String publicKey) {}

   @GetMapping("/public-key")
   public PublicKeyResponse publicKey() {
     return new PublicKeyResponse(vapidProperties.publicKey());
   }
   ```
   Endpoint trả về JSON `{"publicKey":"..."}`, không trả chuỗi trần. Như vậy FE đọc bằng `http.get<{publicKey: string}>` là xong, không phải chỉnh `responseType`.

**Kiểm tra 5.2:**
- [ ] `Invoke-RestMethod http://localhost:8080/api/push/public-key` trả về đúng public key (bắt đầu bằng `B`, dài khoảng 87 ký tự).
- [ ] `git status` không có file nào chứa private key.

---

### 5.3 (chat-server) Lưu subscription: entity, repository, POST/DELETE

1. Entity `PushSubscription`:
   ```java
   @Entity
   public class PushSubscription {
     @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
     @Column(nullable = false) private String username;
     @Column(nullable = false, unique = true, length = 1000) private String endpoint;  // endpoint là URL dài
     @Column(nullable = false) private String p256dh;
     @Column(nullable = false) private String auth;
     @CreationTimestamp @Column(nullable = false) private Instant createdAt;

     protected PushSubscription() {}            // BẮT BUỘC: JPA cần constructor không tham số
     public PushSubscription(String username, String endpoint, String p256dh, String auth) { ... }
     // getter/setter
   }
   ```
   > Thiếu constructor không tham số thì app vẫn khởi động được, nhưng **lần đầu đọc entity từ DB** sẽ lỗi `InstantiationException` / `No default constructor for entity`. Lỗi này không hiện lúc compile.
2. Repository:
   ```java
   public interface PushSubscriptionRepository extends JpaRepository<PushSubscription, Long> {
     Optional<PushSubscription> findByEndpoint(String endpoint);
     List<PushSubscription> findByUsername(String username);      // dùng cho endpoint test ở 5.5
     List<PushSubscription> findByUsernameNot(String username);   // mọi người trừ người gửi
     @Transactional void deleteByEndpoint(String endpoint);       // delete-by-query cần transaction
   }
   ```
3. DTO, **đúng hình dạng JSON mà trình duyệt trả về** từ `subscription.toJSON()`:
   ```java
   // { "username": "alice", "endpoint": "https://...", "expirationTime": null,
   //   "keys": { "p256dh": "...", "auth": "..." } }
   public record SubscribeRequest(
       @NotBlank String username,
       @NotBlank String endpoint,
       Long expirationTime,                     // trình duyệt luôn gửi field này (thường là null)
       @NotNull @Valid Keys keys) {
     public record Keys(@NotBlank String p256dh, @NotBlank String auth) {}
   }

   public record UnsubscribeRequest(@NotBlank String endpoint) {}
   ```
4. `PushSubscriptionService`, với logic **upsert theo endpoint**:
   ```java
   @Transactional
   public void subscribe(SubscribeRequest req) {
     PushSubscription sub = repository.findByEndpoint(req.endpoint())
         .orElseGet(() -> new PushSubscription(req.username(), req.endpoint(),
                                               req.keys().p256dh(), req.keys().auth()));
     sub.setUsername(req.username());        // đổi tên thì cập nhật username
     sub.setP256dh(req.keys().p256dh());
     sub.setAuth(req.keys().auth());
     repository.save(sub);
   }

   public void unsubscribe(String endpoint) { repository.deleteByEndpoint(endpoint); }
   ```
   Vì sao upsert theo `endpoint`? Cùng một trình duyệt đăng ký lại sẽ nhận **cùng endpoint**. Insert mới thì vi phạm `unique`. Cập nhật bản ghi cũ là đúng ý nghĩa: "trình duyệt này giờ thuộc về user X".
5. Thêm vào `PushController`:
   ```java
   @PostMapping("/subscriptions")
   @ResponseStatus(HttpStatus.NO_CONTENT)
   public void subscribe(@Valid @RequestBody SubscribeRequest req) { subscriptionService.subscribe(req); }

   @DeleteMapping("/subscriptions")
   @ResponseStatus(HttpStatus.NO_CONTENT)
   public void unsubscribe(@Valid @RequestBody UnsubscribeRequest req) { subscriptionService.unsubscribe(req.endpoint()); }
   ```
   > Phải có `@RequestBody`. Nếu chỉ viết `subscribe(String endpoint)` thì Spring đọc `endpoint` từ **query param** chứ không đọc từ body JSON, nên giá trị luôn là `null`. Nhớ import `org.springframework.web.bind.annotation.RequestBody`, không phải import của Swagger.
   >
   > `DELETE` có body là hợp lệ. Angular gửi bằng `http.delete(url, { body })`. CORS của bạn đã cho phép `DELETE`.

**Kiểm tra 5.3** (dữ liệu giả, chưa cần FE):
```powershell
$body = '{"username":"alice","endpoint":"https://example.com/fake-1","expirationTime":null,"keys":{"p256dh":"x","auth":"y"}}'
Invoke-RestMethod -Method Post   -Uri http://localhost:8080/api/push/subscriptions -ContentType 'application/json' -Body $body
Invoke-RestMethod -Method Post   -Uri http://localhost:8080/api/push/subscriptions -ContentType 'application/json' -Body $body   # lần 2: không lỗi, không thêm dòng
Invoke-RestMethod -Method Delete -Uri http://localhost:8080/api/push/subscriptions -ContentType 'application/json' -Body '{"endpoint":"https://example.com/fake-1"}'
```
- [ ] Sau 2 lần POST, H2 console (`SELECT * FROM PUSH_SUBSCRIPTION`) chỉ có **1** dòng.
- [ ] Sau DELETE thì bảng trống.
- [ ] POST thiếu `keys` thì trả về 400.

---

### 5.4 (chat-ui) `PushService` và nút "Bật/Tắt thông báo"

1. Tạo `core/push.service.ts`:
   ```ts
   @Injectable({ providedIn: 'root' })
   export class PushService {
     private swPush = inject(SwPush);
     private http = inject(HttpClient);
     private userService = inject(UserService);
     private api = `${environment.apiBase}/api/push`;

     // false khi chạy ng serve (SW tắt) hoặc trình duyệt không hỗ trợ
     readonly isEnabled = this.swPush.isEnabled;

     // swPush.subscription phát ra subscription hiện tại (hoặc null) và phát lại mỗi khi đổi
     readonly subscription = toSignal(this.swPush.subscription, { initialValue: null });
     readonly isSubscribed = computed(() => this.subscription() !== null);

     async enable(): Promise<void> {
       const { publicKey } = await firstValueFrom(
         this.http.get<{ publicKey: string }>(`${this.api}/public-key`));

       // Lần đầu: trình duyệt hiện hộp thoại xin quyền.
       // Đã có subscription với cùng key: trả về subscription cũ, không hỏi lại.
       const sub = await this.swPush.requestSubscription({ serverPublicKey: publicKey });

       await firstValueFrom(this.http.post(`${this.api}/subscriptions`, {
         username: this.userService.username(),
         ...sub.toJSON(),                     // { endpoint, expirationTime, keys: { p256dh, auth } }
       }));
     }

     async disable(): Promise<void> {
       const sub = this.subscription();
       if (!sub) return;
       await firstValueFrom(this.http.delete(`${this.api}/subscriptions`, { body: { endpoint: sub.endpoint } }));
       await this.swPush.unsubscribe();
     }
   }
   ```
   - `requestSubscription` sẽ **reject** khi user bấm "Block", hoặc khi trước đó đã chặn notification cho site. Bọc lời gọi trong `try/catch` rồi hiện thông báo lỗi. Cách gỡ chặn: bấm biểu tượng ổ khoá trên thanh địa chỉ → Notifications → Allow.
   - `Notification.permission === 'denied'` cho biết đã bị chặn. Dùng nó để disable nút và hiện hướng dẫn.
2. Nút trên UI, ví dụ đặt trong `app.html` cạnh phần username:
   ```html
   @if (push.isEnabled) {
     @if (push.isSubscribed()) {
       <button (click)="push.disable()">Tắt thông báo</button>
     } @else {
       <button (click)="push.enable()" [disabled]="!username()">Bật thông báo</button>
     }
   } @else {
     <small>Thông báo chỉ có ở bản build production (cổng 4211).</small>
   }
   ```
   Phải có username rồi mới cho bật, vì BE cần biết subscription thuộc về ai.
3. **Đổi tên khi đang bật thông báo:** sau `setUsername(...)`, nếu `push.isSubscribed()` thì gọi lại `push.enable()`. Nó sẽ không hỏi quyền lần nữa, chỉ POST lại để BE cập nhật `username` (upsert ở 5.3).

**Kiểm tra 5.4** (build lại, chạy ở 4211):
- [ ] Bấm "Bật thông báo" thì trình duyệt hỏi quyền. Cho phép xong, nút chuyển thành "Tắt thông báo".
- [ ] H2 console có 1 dòng với `endpoint` thật (bắt đầu `https://fcm.googleapis.com/...` nếu dùng Chrome).
- [ ] Reload trang, nút vẫn là "Tắt thông báo", vì `swPush.subscription` đọc lại subscription có sẵn.
- [ ] Bấm "Tắt thông báo" thì dòng trong DB biến mất.

---

### 5.5 (chat-server) Gửi push thật và endpoint test

1. Dependency, nếu chưa thêm. Dùng `nl.martijndwars:web-push` **5.1.2** (bản mới nhất trên Maven Central). Thư viện này **không dùng Jackson**, nên không xung đột với Jackson 3 của Boot 4. Nhưng nó kéo theo `bcprov-jdk15on:1.70` (BouncyCastle cũ, đã ngừng phát hành). Hãy loại bản cũ và dùng `bcprov-jdk18on`, vì 2 bản cùng chứa package `org.bouncycastle` nên để cả hai sẽ bị trùng class:
   ```xml
   <dependency>
     <groupId>nl.martijndwars</groupId>
     <artifactId>web-push</artifactId>
     <version>5.1.2</version>
     <exclusions>
       <exclusion>
         <groupId>org.bouncycastle</groupId>
         <artifactId>bcprov-jdk15on</artifactId>
       </exclusion>
     </exclusions>
   </dependency>
   <dependency>
     <groupId>org.bouncycastle</groupId>
     <artifactId>bcprov-jdk18on</artifactId>
     <version>1.87</version>
   </dependency>
   <!-- web-push khai báo 2 thư viện dưới ở scope "runtime": chạy được nhưng code của bạn
        KHÔNG import được. Khai báo lại để đưa về scope compile (cùng version, không đổi gì lúc chạy). -->
   <dependency>
     <groupId>org.apache.httpcomponents</groupId>
     <artifactId>httpcore</artifactId>
     <version>4.4.16</version>   <!-- HttpResponse, EntityUtils -->
   </dependency>
   <dependency>
     <groupId>org.bitbucket.b_c</groupId>
     <artifactId>jose4j</artifactId>
     <version>0.7.9</version>    <!-- pushService.send() khai báo throws JoseException -->
   </dependency>
   ```
   > **Vì sao cần `httpcore` và `jose4j`?**
   > - Trong pom của `web-push`, hai thư viện này có scope `runtime`. Maven đưa chúng vào lúc chạy, nhưng **không** đưa vào lúc compile.
   > - Thiếu `httpcore`, IDE báo `The import org.apache.http cannot be resolved`.
   > - Thiếu `jose4j`, khi compile sẽ báo `cannot access org.jose4j.lang.JoseException`. Lỗi này xuất hiện dù bạn không import gì từ jose4j, vì `send()` khai báo `throws JoseException`.
   > - Xem scope của từng thư viện bằng lệnh `.\mvnw.cmd dependency:tree`.
   >
   > Sửa pom xong, VS Code phải nạp lại project thì mới hết báo lỗi. Nếu VS Code không tự hỏi, mở Command Palette và chạy **Java: Reload Projects**.

   > **Đã kiểm tra:** với các dependency trên, toàn bộ code Step 5 compile được bằng `mvnw compile`. Với Java 21, thư viện tạo được request push hoàn chỉnh: ký VAPID (JWT ES256) và mã hoá payload `aes128gcm`. Chưa kiểm tra bước POST thật tới Push Service, bước này là phần "Kiểm tra 5.5" của bạn. Nếu gặp lỗi BouncyCastle như `NoSuchMethodError`, hãy bỏ `exclusion` và dùng `bcprov-jdk15on:1.70` đi kèm để so sánh.
2. Payload, dùng `record` để Jackson tạo đúng JSON như ở 5.1:
   ```java
   public record PushPayload(PushNotification notification) {

     public record PushNotification(String title, String body, String icon, String tag, Map<String, Object> data) {}

     public static PushPayload newMessage(MessageResponse m) {
       String url = "/rooms/" + m.roomId();
       return new PushPayload(new PushNotification(
           "#" + m.roomId() + " · " + m.sender(),
           m.content(),
           "/icons/icon-192x192.png",
           "room-" + m.roomId(),          // cùng tag: notification mới thay thế cái cũ của cùng phòng
           Map.of("onActionClick", Map.of("default",
               Map.of("operation", "navigateLastFocusedOrOpen", "url", url)))));
     }
   }
   ```
   Payload tối đa khoảng **4KB** sau khi mã hoá. Với tin rất dài, nên cắt `body`, ví dụ còn 200 ký tự.
3. `push/PushNotificationService.java`, file đầy đủ. Đặt tên khác `nl.martijndwars.webpush.PushService` để khỏi trùng tên với class của thư viện:
   ```java
   package com.example.chat.push;

   import java.security.GeneralSecurityException;
   import java.security.Security;

   import org.apache.http.HttpResponse;
   import org.apache.http.util.EntityUtils;
   import org.bouncycastle.jce.provider.BouncyCastleProvider;
   import org.slf4j.Logger;
   import org.slf4j.LoggerFactory;
   import org.springframework.stereotype.Service;

   import com.example.chat.config.VapidProperties;

   import nl.martijndwars.webpush.Encoding;
   import nl.martijndwars.webpush.Notification;
   import nl.martijndwars.webpush.PushService;
   import nl.martijndwars.webpush.Subscription;
   import tools.jackson.databind.json.JsonMapper;

   @Service
   public class PushNotificationService {

     private static final Logger log = LoggerFactory.getLogger(PushNotificationService.class);

     static { // đăng ký BouncyCastle một lần, trước khi tạo PushService
       if (Security.getProvider("BC") == null) {
         Security.addProvider(new BouncyCastleProvider());
       }
     }

     private final PushService pushService; // nl.martijndwars.webpush.PushService
     private final PushSubscriptionRepository repository;
     private final JsonMapper jsonMapper; // Jackson 3, Boot 4 tạo sẵn bean

     public PushNotificationService(
         VapidProperties vapid,
         PushSubscriptionRepository repository,
         JsonMapper jsonMapper) throws GeneralSecurityException {
       this.pushService = new PushService(vapid.publicKey(), vapid.privateKey(), vapid.subject());
       this.repository = repository;
       this.jsonMapper = jsonMapper;
     }

     public void sendTo(PushSubscription sub, PushPayload payload) {
       try {
         Subscription target = new Subscription(
             sub.getEndpoint(),
             new Subscription.Keys(sub.getP256dh(), sub.getAuth()));
         Notification notification = new Notification(target, jsonMapper.writeValueAsString(payload));

         HttpResponse res = pushService.send(notification, Encoding.AES128GCM);
         int status = res.getStatusLine().getStatusCode();

         if (status == 404 || status == 410) { // subscription đã chết
           repository.delete(sub);
           log.info("Xoá subscription hết hạn của {}", sub.getUsername());
         } else if (status >= 400) {
           log.warn("Push lỗi {} cho {}: {}", status, sub.getUsername(), EntityUtils.toString(res.getEntity()));
         } else {
           log.info("Push OK ({}) cho {}", status, sub.getUsername());
         }
       } catch (Exception e) {
         log.error("Không gửi được push cho {}", sub.getUsername(), e);
       }
     }
   }
   ```
   - **Cẩn thận import `JsonMapper`.** Classpath có cả Jackson 2 lẫn Jackson 3, nên IDE có thể gợi ý `com.fasterxml.jackson.databind.json.JsonMapper` (Jackson 2). Phải chọn **`tools.jackson.databind.json.JsonMapper`**, vì Boot 4 chỉ tạo bean cho Jackson 3. Chọn nhầm thì app không khởi động được và báo lỗi `No qualifying bean of type JsonMapper`.
   - Nếu ở 5.3 bạn đã gộp `subscribe()` và `unsubscribe()` vào class này thay vì tách ra `PushSubscriptionService`, cứ giữ nguyên hai method đó. Thêm phần còn lại của file trên vào.
   - **Luôn truyền `Encoding.AES128GCM`.** `send(notification)` một tham số mặc định dùng `AESGCM`, một bản nháp cũ của chuẩn. `AES128GCM` là chuẩn chính thức (RFC 8291), mọi trình duyệt hiện nay đều hỗ trợ.
   - Push Service trả **201** là thành công.
4. **Endpoint test** (tạm thời): gửi push cho mọi subscription của một user. Endpoint này cho phép test phần gửi mà chưa cần presence. `push/PushController.java` đầy đủ sau khi thêm endpoint test:
   ```java
   package com.example.chat.push;

   import java.time.Instant;

   import org.springframework.http.HttpStatus;
   import org.springframework.web.bind.annotation.DeleteMapping;
   import org.springframework.web.bind.annotation.GetMapping;
   import org.springframework.web.bind.annotation.PathVariable;
   import org.springframework.web.bind.annotation.PostMapping;
   import org.springframework.web.bind.annotation.RequestBody;
   import org.springframework.web.bind.annotation.RequestMapping;
   import org.springframework.web.bind.annotation.ResponseStatus;
   import org.springframework.web.bind.annotation.RestController;

   import com.example.chat.config.VapidProperties;
   import com.example.chat.dto.MessageResponse;

   import jakarta.validation.Valid;

   @RestController
   @RequestMapping("/api/push")
   public class PushController {

     private final VapidProperties vapidProperties;
     private final PushSubscriptionService subscriptionService;
     private final PushSubscriptionRepository subscriptionRepository;
     private final PushNotificationService pushNotificationService;

     public PushController(
         VapidProperties vapidProperties,
         PushSubscriptionService subscriptionService,
         PushSubscriptionRepository subscriptionRepository,
         PushNotificationService pushNotificationService) {
       this.vapidProperties = vapidProperties;
       this.subscriptionService = subscriptionService;
       this.subscriptionRepository = subscriptionRepository;
       this.pushNotificationService = pushNotificationService;
     }

     @GetMapping("/public-key")
     public PublicKeyResponse publicKey() {
       return new PublicKeyResponse(vapidProperties.publicKey());
     }

     @PostMapping("/subscriptions")
     @ResponseStatus(HttpStatus.NO_CONTENT)
     public void subscribe(@Valid @RequestBody SubscribeRequest req) {
       subscriptionService.subscribe(req);
     }

     @DeleteMapping("/subscriptions")
     @ResponseStatus(HttpStatus.NO_CONTENT)
     public void unsubscribe(@Valid @RequestBody UnsubscribeRequest req) {
       subscriptionService.unsubscribe(req.endpoint());
     }

     // TẠM THỜI cho 5.5: xoá sau khi xong 5.7
     @PostMapping("/test/{username}")
     @ResponseStatus(HttpStatus.NO_CONTENT)
     public void test(@PathVariable String username) {
       MessageResponse fake = new MessageResponse(null, "Push test", "general", "server", Instant.now(), "test");
       subscriptionRepository.findByUsername(username)
           .forEach(sub -> pushNotificationService.sendTo(sub, PushPayload.newMessage(fake)));
     }
   }
   ```
   Nếu bạn đã gộp `subscribe()`/`unsubscribe()` vào `PushNotificationService`, hãy bỏ `PushSubscriptionService` khỏi controller và gọi `pushNotificationService.subscribe(req)` thay thế.

**Kiểm tra 5.5:**
- Trong Chrome, đặt tên `alice` và bấm "Bật thông báo". **Đóng tab** (giữ Chrome chạy) rồi chạy:
  ```powershell
  Invoke-RestMethod -Method Post http://localhost:8080/api/push/test/alice
  ```
- [ ] Notification hiện lên, dù không còn tab nào của app.
- [ ] Click vào thì mở `/rooms/general`.
- [ ] Trong Chrome, vào `chrome://settings/content/notifications` và xoá quyền của localhost. Gọi lại endpoint test: log BE in ra "Xoá subscription hết hạn" và dòng trong DB biến mất. Tuỳ trình duyệt, có thể phải gửi 1–2 lần mới nhận được 410.

> **Đóng tab chứ không tắt hẳn trình duyệt.** Push chỉ tới được khi trình duyệt đang chạy, kể cả chạy nền. Nếu tắt hẳn Chrome, push sẽ được giữ lại (theo `TTL`) và hiện khi bạn mở lại Chrome.

---

### 5.6 Theo dõi ai đang online (presence)

Mục tiêu: user đang mở app thì đã nhận tin qua WebSocket, **không** gửi push cho họ nữa.

**FE:** gửi `username` trong header của frame STOMP `CONNECT`. `core/chat.service.ts` đầy đủ, các chỗ thay đổi có ghi chú `MỚI ở 5.6`:
```ts
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { RxStomp } from '@stomp/rx-stomp';
import { distinctUntilChanged, map, Observable, skip } from 'rxjs';
import { environment } from '../../environments/environment';
import { MessageResponse, SendMessageRequest, WebSocketError } from '../model/message.model';
import { OutboxEntity } from './offline-db';
import { UserService } from './user.service';

@Injectable({ providedIn: 'root' })
export class ChatService {
  private http = inject(HttpClient);
  private userService = inject(UserService); // MỚI ở 5.6
  private rxStomp = new RxStomp();
  readonly connected$ = this.rxStomp.connected$;
  readonly state$ = this.rxStomp.connectionState$;

  constructor() {
    this.rxStomp.configure({
      brokerURL: environment.wsUrl,
      reconnectDelay: 3000,
      // MỚI ở 5.6: chạy trước MỖI lần connect/reconnect, nên luôn gửi tên mới nhất
      beforeConnect: (client) => {
        client.configure({ connectHeaders: { username: this.userService.username() } });
      },
    });
    this.rxStomp.activate();

    // MỚI ở 5.6: đổi tên thì ngắt rồi kết nối lại, để BE nhận CONNECT với tên mới
    toObservable(this.userService.username)
      .pipe(skip(1), distinctUntilChanged())
      .subscribe(async () => {
        await this.rxStomp.deactivate();
        this.rxStomp.activate();
      });
  }

  history(roomId: string): Observable<MessageResponse[]> {
    return this.http.get<MessageResponse[]>(`${environment.apiBase}/api/rooms/${roomId}/messages`);
  }

  watch(roomId: string): Observable<MessageResponse> {
    return this.rxStomp
      .watch(`/topic/rooms/${roomId}`)
      .pipe(map((message) => JSON.parse(message.body) as MessageResponse));
  }

  send(roomId: string, req: SendMessageRequest): void {
    this.rxStomp.publish({
      destination: `/app/rooms/${roomId}/send`,
      body: JSON.stringify(req),
    });
  }

  errors(): Observable<WebSocketError> {
    return this.rxStomp
      .watch('/user/queue/errors')
      .pipe(map((message) => JSON.parse(message.body) as WebSocketError));
  }

  sendViaRest(message: OutboxEntity) {
    return this.http.post<MessageResponse>(
      `${environment.apiBase}/api/rooms/${message.roomId}/messages`,
      {
        sender: message.sender,
        content: message.content,
        clientId: message.clientId,
      },
    );
  }
}
```
- **Vì sao phải dùng `beforeConnect`, không đặt thẳng `connectHeaders`?** Lần đầu vào app, `ChatService` đã kết nối từ trước khi user nhập tên. Đặt `connectHeaders` một lần lúc khởi tạo thì header sẽ mãi là chuỗi rỗng.
- `skip(1)` để bỏ giá trị đầu tiên mà `toObservable` phát ra ngay khi subscribe.

**BE:** tạo `presence/PresenceTracker.java`:
```java
package com.example.chat.presence;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

@Component
public class PresenceTracker {

  private static final Logger log = LoggerFactory.getLogger(PresenceTracker.class);

  // sessionId -> username. Map theo session, không theo username,
  // vì một user có thể mở nhiều tab: đóng 1 tab thì chưa được coi là offline.
  private final Map<String, String> sessions = new ConcurrentHashMap<>();

  @EventListener
  public void onConnect(SessionConnectEvent event) {
    StompHeaderAccessor accessor = StompHeaderAccessor.wrap(event.getMessage());
    String username = accessor.getFirstNativeHeader("username");   // header do FE gửi lúc CONNECT
    if (username != null && !username.isBlank()) {
      sessions.put(accessor.getSessionId(), username);
      log.info("{} online (session {})", username, accessor.getSessionId());
    }
  }

  @EventListener
  public void onDisconnect(SessionDisconnectEvent event) {
    String username = sessions.remove(event.getSessionId());
    if (username != null) log.info("{} offline (session {})", username, event.getSessionId());
  }

  public boolean isOnline(String username) {
    return sessions.containsValue(username);
  }
}
```
- `SessionConnectEvent` mang frame `CONNECT` gốc, nên đọc được header tự đặt (native header).
- Đóng tab thì trình duyệt đóng WebSocket, và `SessionDisconnectEvent` tới gần như ngay lập tức.
- Map nằm trong bộ nhớ, nên restart BE thì mất. Không sao, vì client sẽ tự reconnect và gửi lại `CONNECT`.

**Kiểm tra 5.6:**
- [ ] Mở app với tên `alice`: log BE có dòng `alice online`.
- [ ] Đổi tên sang `alice2`: log có `alice offline`, rồi `alice2 online`.
- [ ] Đóng tab: log có `alice2 offline`.

---

### 5.7 (chat-server) Gửi push khi có tin mới

1. Bật `@EnableAsync` trong `ChatServerApplication.java`:
   ```java
   package com.example.chat;

   import org.springframework.boot.SpringApplication;
   import org.springframework.boot.autoconfigure.SpringBootApplication;
   import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
   import org.springframework.scheduling.annotation.EnableAsync;

   @SpringBootApplication
   @ConfigurationPropertiesScan
   @EnableAsync
   public class ChatServerApplication {

     public static void main(String[] args) {
       SpringApplication.run(ChatServerApplication.class, args);
     }
   }
   ```
2. `push/PushNotificationService.java` đầy đủ sau 5.7. So với 5.5, file có thêm `PresenceTracker` và `notifyNewMessage`, và có 3 import mới: `Async`, `MessageResponse`, `PresenceTracker`:
   ```java
   package com.example.chat.push;

   import java.security.GeneralSecurityException;
   import java.security.Security;

   import org.apache.http.HttpResponse;
   import org.apache.http.util.EntityUtils;
   import org.bouncycastle.jce.provider.BouncyCastleProvider;
   import org.slf4j.Logger;
   import org.slf4j.LoggerFactory;
   import org.springframework.scheduling.annotation.Async;
   import org.springframework.stereotype.Service;

   import com.example.chat.config.VapidProperties;
   import com.example.chat.dto.MessageResponse;
   import com.example.chat.presence.PresenceTracker;

   import nl.martijndwars.webpush.Encoding;
   import nl.martijndwars.webpush.Notification;
   import nl.martijndwars.webpush.PushService;
   import nl.martijndwars.webpush.Subscription;
   import tools.jackson.databind.json.JsonMapper;

   @Service
   public class PushNotificationService {

     private static final Logger log = LoggerFactory.getLogger(PushNotificationService.class);

     static { // đăng ký BouncyCastle một lần, trước khi tạo PushService
       if (Security.getProvider("BC") == null) {
         Security.addProvider(new BouncyCastleProvider());
       }
     }

     private final PushService pushService; // nl.martijndwars.webpush.PushService
     private final PushSubscriptionRepository repository;
     private final JsonMapper jsonMapper; // Jackson 3, Boot 4 tạo sẵn bean
     private final PresenceTracker presenceTracker; // MỚI ở 5.7

     public PushNotificationService(
         VapidProperties vapid,
         PushSubscriptionRepository repository,
         JsonMapper jsonMapper,
         PresenceTracker presenceTracker) throws GeneralSecurityException {
       this.pushService = new PushService(vapid.publicKey(), vapid.privateKey(), vapid.subject());
       this.repository = repository;
       this.jsonMapper = jsonMapper;
       this.presenceTracker = presenceTracker;
     }

     // MỚI ở 5.7: chạy trên thread khác, không làm chậm việc gửi chat
     @Async
     public void notifyNewMessage(MessageResponse message) {
       log.info("notifyNewMessage chạy trên thread {}", Thread.currentThread().getName());
       PushPayload payload = PushPayload.newMessage(message);
       repository.findByUsernameNot(message.sender()).stream()
           .filter(sub -> !presenceTracker.isOnline(sub.getUsername())) // đang online thì đã nhận qua WebSocket
           .forEach(sub -> sendTo(sub, payload));
     }

     public void sendTo(PushSubscription sub, PushPayload payload) {
       try {
         Subscription target = new Subscription(
             sub.getEndpoint(),
             new Subscription.Keys(sub.getP256dh(), sub.getAuth()));
         Notification notification = new Notification(target, jsonMapper.writeValueAsString(payload));

         HttpResponse res = pushService.send(notification, Encoding.AES128GCM);
         int status = res.getStatusLine().getStatusCode();

         if (status == 404 || status == 410) { // subscription đã chết
           repository.delete(sub);
           log.info("Xoá subscription hết hạn của {}", sub.getUsername());
         } else if (status >= 400) {
           log.warn("Push lỗi {} cho {}: {}", status, sub.getUsername(), EntityUtils.toString(res.getEntity()));
         } else {
           log.info("Push OK ({}) cho {}", status, sub.getUsername());
         }
       } catch (Exception e) {
         log.error("Không gửi được push cho {}", sub.getUsername(), e);
       }
     }
   }
   ```
   Demo này gửi push cho mọi phòng, vì app chưa có khái niệm "thành viên phòng". Nếu bạn đã gộp `subscribe()`/`unsubscribe()` vào class này thì giữ nguyên chúng.
3. `service/MessageService.java` đầy đủ. Gọi `notifyNewMessage` ngay sau `convertAndSend(...)`, tức là **chỉ ở nhánh tin mới**. Nhánh trả tin cũ (trùng `clientId`) đã `return` sớm, nên không gửi push lần nữa:
   ```java
   package com.example.chat.service;

   import java.util.List;
   import java.util.Optional;

   import org.springframework.messaging.simp.SimpMessagingTemplate;
   import org.springframework.stereotype.Service;
   import org.springframework.transaction.annotation.Transactional;

   import com.example.chat.dto.MessageResponse;
   import com.example.chat.dto.SendMessageRequest;
   import com.example.chat.entity.Message;
   import com.example.chat.mapper.MessageMapper;
   import com.example.chat.push.PushNotificationService;
   import com.example.chat.repository.MessageRepository;

   @Service
   public class MessageService {

     private final MessageRepository messageRepository;
     private final MessageMapper messageMapper;
     private final SimpMessagingTemplate simpMessagingTemplate;
     private final PushNotificationService pushNotificationService; // MỚI ở 5.7

     public MessageService(
       MessageRepository messageRepository,
       MessageMapper messageMapper,
       SimpMessagingTemplate simpMessagingTemplate,
       PushNotificationService pushNotificationService
     ) {
       this.messageRepository = messageRepository;
       this.messageMapper = messageMapper;
       this.simpMessagingTemplate = simpMessagingTemplate;
       this.pushNotificationService = pushNotificationService;
     }

     @Transactional
     public MessageResponse send(String roomId, SendMessageRequest req) {
       // Nếu clientId đã tồn tại -> trả về message cũ (idempotent)
       Optional<Message> optionalMessage = messageRepository.findByClientId(req.clientId());
       if(optionalMessage.isPresent()) {
         Message message = optionalMessage.get();
         return messageMapper.toResponse(message);
       }

       // Tạo Message, save, map sang DTO
       Message savedMessage = messageRepository.save(messageMapper.toEntity(roomId, req));

       MessageResponse messageResponse = messageMapper.toResponse(savedMessage);

       // Broadcast cho các Client trong room
       simpMessagingTemplate.convertAndSend(
           "/topic/rooms/" + roomId,
           messageResponse
       );

       // MỚI ở 5.7: push cho người đang offline. @Async nên dòng này trả về ngay.
       pushNotificationService.notifyNewMessage(messageResponse);

       return messageResponse;
     }

     @Transactional(readOnly = true)
     public List<MessageResponse> history(String roomId) {
       return messageRepository.findTop50ByRoomIdOrderByCreatedAtDesc(roomId)
         .reversed()
         .stream()
         .map(messageMapper::toResponse)
         .toList();
     }
   }
   ```

**Hai lỗi kinh điển của `@Async`:**
- **Quên `@EnableAsync`**: method vẫn chạy, nhưng chạy **đồng bộ**. Gửi chat sẽ chậm đi đúng bằng thời gian gọi tới Push Service.
- **Gọi từ chính class đó** (self-invocation): `this.notifyNewMessage(...)` bên trong `PushNotificationService` không đi qua proxy của Spring, nên cũng chạy đồng bộ. Cách gọi đúng là từ một bean khác, ở đây là `MessageService`.

Cách kiểm tra method có chạy nền không: xem dòng log `notifyNewMessage chạy trên thread ...`. Tên thread phải là `task-1`, `task-2`..., không phải `http-nio-...` hay `clientInboundChannel-...`.

4. Xong 5.7 thì xoá endpoint test ở 5.5, hoặc giữ lại nhưng chỉ bật trong profile `local`.

---

### Done khi...
- [ ] (5.1) Nút Push trong DevTools hiện đúng 1 notification. Click vào thì mở đúng phòng.
- [ ] (5.4) Bấm "Bật thông báo" thì trình duyệt hỏi quyền. Sau khi cho phép, DB có bản ghi subscription với endpoint thật.
- [ ] Chrome dùng `alice`, Edge dùng `bob`, cả hai đã bật thông báo. **Đóng tab** của alice, rồi bob gửi tin trong `#tech`: alice nhận notification `#tech · bob`. Click vào thì mở `/rooms/tech`.
- [ ] Alice đang mở app (ở bất kỳ phòng nào) thì **không** nhận push, chỉ nhận qua WebSocket.
- [ ] Bob không nhận push cho chính tin của mình.
- [ ] Tắt thông báo thì subscription bị xoá ở cả trình duyệt lẫn DB.
- [ ] Subscription hết hạn (404/410) tự bị xoá khỏi DB.
- [ ] Private key không có trong git: `git grep <vài ký tự đầu của private key>` không ra kết quả.

### Lỗi hay gặp ở Step 5

| Triệu chứng | Nguyên nhân thường gặp |
|---|---|
| `push.isEnabled` = false, không hiện nút | Đang chạy `ng serve`. Dùng bản build ở cổng 4211. |
| Bấm Push trong DevTools mà không thấy gì | Chưa cấp quyền (`Notification.permission`), Windows chặn thông báo của trình duyệt hoặc đang bật Do not disturb, hoặc payload không phải JSON / thiếu key `notification`. |
| Hiện **2** notification cho mỗi push | `custom-sw.js` vẫn còn handler `push`, hoặc trình duyệt vẫn chạy SW cũ (bật **Update on reload**). |
| `requestSubscription` báo `NotAllowedError` | User đã chặn notification cho site. Gỡ chặn ở biểu tượng ổ khoá → Notifications. |
| POST subscription trả 400 | Body không đúng hình dạng `SubscribeRequest`, ví dụ quên spread `...sub.toJSON()`, hoặc thiếu `@RequestBody`. |
| Lỗi `No default constructor for entity` | Entity `PushSubscription` thiếu `protected PushSubscription() {}`. |
| Push Service trả **403** | Subscription được tạo bằng public key khác với private key BE đang dùng, ví dụ sau khi tạo lại VAPID keys. Tắt rồi bật lại thông báo. |
| Push Service trả **400** / `UnauthorizedRegistration` | `subject` không phải dạng `mailto:...` hoặc `https://...`, hoặc key bị dán thiếu ký tự. |
| Push Service trả **413** | Payload quá 4KB. Cắt bớt `body`. |
| User đang mở app vẫn nhận push | Log BE không có dòng `... online`, tức FE chưa gửi header `username` (kiểm tra `beforeConnect`). Hoặc user đang mở app ở trình duyệt khác với trình duyệt đã đăng ký push. |
| Alice nhận push dành cho người khác, hoặc ngược lại | Dùng 2 tab cùng một trình duyệt. Subscription gắn với trình duyệt, nên tab đăng ký sau ghi đè username. Dùng 2 trình duyệt. |
| Gửi chat bị chậm khi có nhiều subscription | `@Async` không có tác dụng: thiếu `@EnableAsync`, hoặc gọi method từ chính class đó. |

### Đọc thêm
- Angular push: https://angular.dev/ecosystem/service-workers/push-notifications
- MDN Push API: https://developer.mozilla.org/en-US/docs/Web/API/Push_API
- web.dev push: https://web.dev/articles/push-notifications-overview
- webpush-java: https://github.com/web-push-libs/webpush-java
- Spring WebSocket events: https://docs.spring.io/spring-framework/reference/web/websocket/stomp/application-context-events.html
- Spring `@Async`: https://docs.spring.io/spring-framework/reference/integration/scheduling.html#scheduling-annotation-support-async

---

## Step 6: (Tuỳ chọn) Nâng cao

- **Install prompt:** bắt sự kiện `beforeinstallprompt` rồi hiện nút "Cài app". Kiểm tra manifest ở DevTools → Application → Manifest.
- **Badge:** gọi `navigator.setAppBadge(unreadCount)` khi có tin chưa đọc (chỉ có tác dụng khi app đã được cài).
- **Test trên điện thoại** (bắt buộc HTTPS):
  - Chạy `cloudflared tunnel --url http://localhost:4211` cho FE và một tunnel nữa cho BE, rồi cập nhật `environment.ts` và CORS theo URL tunnel.
  - iOS: phải "Add to Home Screen" thì mới nhận được Web Push (iOS 16.4 trở lên).
- **Deploy:** FE lên Cloudflare Pages hoặc Netlify (nhớ cấu hình SPA fallback về `index.html`). BE lên Render free tier. H2 file sẽ mất dữ liệu khi server khởi động lại, nên muốn giữ dữ liệu thì chuyển sang PostgreSQL.

---

## Phụ lục A: Lỗi hay gặp

| Triệu chứng | Nguyên nhân / Cách xử lý |
|---|---|
| Không thấy Service Worker khi chạy `ng serve` | Bình thường, vì `enabled: !isDevMode()`. Hãy test bằng bản build và `http-server`. |
| `GET /custom-sw.js` trả 404 | Asset trong `angular.json` khai báo sai đường dẫn, hoặc SW cũ đang được đăng ký. Vào DevTools → Application → Service Workers → **Unregister**. |
| Sửa code rồi nhưng trình duyệt vẫn chạy bản cũ | SW đang trả bản cache. Reload 2 lần, bật "Update on reload", hoặc Clear site data. |
| Lỗi CORS khi chạy bản build ở :4211 | Thêm origin `http://localhost:4211` vào `CorsConfig` và `setAllowedOriginPatterns`. |
| WebSocket không kết nối được khi `ng serve` | Thiếu `"ws": true` trong `proxy.conf.json`; `proxyConfig` đặt trong `"configurations"` thay vì `"options"`; chưa khởi động lại `ng serve` sau khi sửa proxy; hoặc `wsUrl` ghi cứng một port khác với port `ng serve` đang chạy (nên dùng `location.host`). |
| `@SendToUser` không gửi lỗi về client | Broker chưa có `"/queue"` (`enableSimpleBroker("/topic", "/queue")`), hoặc client chưa subscribe `/user/queue/errors`. |
| `swPush.isEnabled` = false | Đang chạy `ng serve`, đang ở cửa sổ ẩn danh (một số trình duyệt), hoặc trang không phải HTTPS/localhost. |
| Đã cho phép thông báo nhưng không thấy notification | Windows Focus Assist / Do Not Disturb đang bật, quyền thông báo của Chrome trong Windows bị tắt, hoặc payload thiếu key `notification`. |
| Push trả về 403 | Public key ở FE và key pair ở BE không cùng một cặp, hoặc `subject` sai format (phải là `mailto:` hoặc `https:`). |
| UI không cập nhật khi có tin mới | App zoneless, nên phải `set`/`update` signal thay vì gán thẳng vào mảng. |

## Phụ lục B: Quy trình review với Claude

1. Mỗi step commit với message dạng `step N: ...`. Nên chia thành nhiều commit nhỏ.
2. Nhắn `review step N`. Có thể kèm câu hỏi cụ thể hoặc phần bạn chưa chắc.
3. Claude xem `git log --oneline` và `git diff` của các commit thuộc step đó, đối chiếu với checklist "Done khi..." rồi góp ý theo các mục: lỗi, bảo mật, cách viết chuẩn Spring/Angular, và những gì nên học thêm.
4. Sửa theo góp ý, commit `step N: fix review`, rồi chuyển sang step tiếp theo.
