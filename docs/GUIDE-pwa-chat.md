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

**Mục tiêu:** khi user đã đóng tab và có tin mới trong phòng, user nhận notification của hệ điều hành. Click vào thì mở đúng phòng.

**Khái niệm:**
- Push API, Notification API, quyền thông báo (permission).
- **VAPID:** cặp khoá public/private để Push Service biết push đến từ server của bạn.
- `PushSubscription` gồm `endpoint`, `keys.p256dh` và `keys.auth`. Payload được mã hoá đầu-cuối nên Push Service không đọc được nội dung.
- Mã lỗi 404/410 nghĩa là subscription đã hết hạn.

Luồng:
```
FE: SwPush.requestSubscription(publicKey) ─► POST /api/push/subscriptions (username + subscription)
BE: có tin mới ─► chọn các user KHÔNG online, khác sender ─► web-push ─► Push Service ─► SW hiển thị notification
```

### Việc cần làm (chat-server)

1. Tạo VAPID keys bằng lệnh `npx web-push generate-vapid-keys` (chạy trong `chat-ui`).

   **Không commit private key.** Đặt key trong biến môi trường, hoặc trong `application-local.yml` (nhớ thêm file này vào `.gitignore`):
   ```yaml
   vapid:
     public-key: ${VAPID_PUBLIC_KEY}
     private-key: ${VAPID_PRIVATE_KEY}
     subject: mailto:you@example.com
   ```
   Đọc config bằng `@ConfigurationProperties(prefix = "vapid")` với một `record VapidProperties`.
2. Thêm dependency. Bản mới nhất của `nl.martijndwars:web-push` là **5.1.2** (đã kiểm tra trên Maven Central). Thư viện này **không dùng Jackson**, nên không xung đột với Jackson 3 của Boot 4. Nhưng nó kéo theo `bcprov-jdk15on:1.70` (BouncyCastle cũ, đã ngừng phát hành) và `jose4j:0.7.9`. Hãy loại bản cũ và dùng `bcprov-jdk18on`, vì 2 bản cùng chứa package `org.bouncycastle` nên để cả hai sẽ bị trùng class:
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
   ```
   > Tôi chưa chạy thử thư viện này trên Boot 4. Việc kiểm tra mới dừng ở mức đọc `pom` của nó. Nếu bạn gặp lỗi khi gửi push (ví dụ `NoSuchMethodError` trong BouncyCastle), hãy bỏ `exclusion` và dùng đúng `bcprov-jdk15on:1.70` đi kèm để so sánh. Nếu vẫn lỗi, nhắn tôi để cân nhắc thư viện thay thế `com.zerodeplibs:zerodep-web-push-java` (Java 11+, có ví dụ với Spring Boot).

   Lúc khởi động app, đăng ký provider:
   ```java
   if (Security.getProvider("BC") == null) Security.addProvider(new BouncyCastleProvider());
   ```
3. Tạo package `push`:
   - Entity `PushSubscription`: `id`, `username`, `endpoint` (unique, `length = 1000`), `p256dh`, `auth`, `createdAt`.
   - `PushController`:
     - `GET /api/push/public-key` trả về public key.
     - `POST /api/push/subscriptions` upsert theo endpoint.
     - `DELETE /api/push/subscriptions` xoá theo endpoint.
   - `PushNotificationService`. Đặt tên khác với class `nl.martijndwars.webpush.PushService` để khỏi trùng.
     ```java
     // new nl.martijndwars.webpush.PushService(publicKey, privateKey, subject)
     // new Subscription(endpoint, new Subscription.Keys(p256dh, auth))
     // HttpResponse res = pushService.send(new Notification(subscription, payloadJson));
     // TODO: status 404/410 -> xoá subscription
     ```
4. Payload phải đúng format mà Angular Service Worker hiểu. (Boot 4 dùng Jackson 3: để tạo chuỗi JSON, inject bean `tools.jackson.databind.json.JsonMapper` rồi gọi `writeValueAsString(...)`. Đừng tự `new ObjectMapper()` từ `com.fasterxml.jackson.databind`, vì project không còn Jackson 2 databind theo mặc định. Hoặc đơn giản hơn là dựng chuỗi JSON bằng `record` + `JsonMapper`.) Có key `notification` thì SW tự hiển thị, không cần viết thêm code:
   ```json
   {
     "notification": {
       "title": "#general · alice",
       "body": "Xin chào!",
       "icon": "icons/icon-192x192.png",
       "data": {
         "onActionClick": {
           "default": { "operation": "navigateLastFocusedOrOpen", "url": "/rooms/general" }
         }
       }
     }
   }
   ```
5. Theo dõi ai đang online bằng `presence/PresenceListener`:
   - FE gửi header `username` lúc CONNECT (`rxStomp.configure({ connectHeaders: { username } })`).
   - BE nghe `SessionConnectEvent` / `SessionDisconnectEvent`, dùng `StompHeaderAccessor.wrap(event.getMessage())` để lấy `sessionId` và header `username`. Lưu vào một `ConcurrentHashMap`.
   - Cung cấp method `isOnline(username)`.
6. Trong `MessageService.send`, sau khi broadcast, gọi gửi push (thêm `@Async` và `@EnableAsync` để không chặn luồng chat). Chỉ gửi cho subscription có `username` khác sender **và** đang offline.

### Việc cần làm (chat-ui)

1. Tạo `core/push.service.ts`:
   - `isEnabled = swPush.isEnabled` (bằng false khi chạy `ng serve` hoặc khi trình duyệt không hỗ trợ).
   - `enable()`: lấy public key, gọi `swPush.requestSubscription({ serverPublicKey })`, rồi POST `{ username, ...sub.toJSON() }` lên BE.
   - `disable()`: gọi `swPush.unsubscribe()` và DELETE trên BE.
   - Theo dõi trạng thái qua `swPush.subscription`.
2. Thêm nút "Bật/Tắt thông báo" trên UI.
3. Sửa `src/custom-sw.js`: **xoá** handler `notificationclick`, vì `ngsw-worker.js` đã xử lý `onActionClick`. Để lại thì một click sẽ mở 2 cửa sổ.

### Done khi...
- [ ] Bấm "Bật thông báo" thì trình duyệt hỏi quyền. Sau khi cho phép, DB có bản ghi subscription.
- [ ] Đóng tab của user A, gửi tin từ user B: A nhận được notification của hệ điều hành.
- [ ] Click vào notification thì mở đúng `/rooms/<id>`.
- [ ] A đang mở app thì **không** nhận push, chỉ nhận qua WebSocket.
- [ ] Tắt thông báo thì subscription bị xoá ở cả trình duyệt lẫn DB.
- [ ] Private key không có trong git: `git grep <vài ký tự đầu của key>` không ra kết quả.
- [ ] Thử nút **Push** trong DevTools → Application → Service Workers với payload JSON ở trên.

### Đọc thêm
- Angular push: https://angular.dev/ecosystem/service-workers/push-notifications
- MDN Push API: https://developer.mozilla.org/en-US/docs/Web/API/Push_API
- web.dev push: https://web.dev/articles/push-notifications-overview
- webpush-java: https://github.com/web-push-libs/webpush-java
- Spring WebSocket events: https://docs.spring.io/spring-framework/reference/web/websocket/stomp/application-context-events.html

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
