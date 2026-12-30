# ADR-0014: 댓글 1단계 답글(`parentId`), 스레드 응답(`replies`) 및 트랜잭션 연쇄 삭제

- **상태**: 채택됨 (Accepted — `ADR-0009`의 단일 계층 댓글 구조를 1단계 답글 스레드 구조로 확장)
- **날짜**: 2026-12-30

## 1. 배경

8차 확장(`ADR-0013`)으로 `blog-system-front`의 회원·인증·게시글 API 계약 정렬을 완료했습니다.
`blog-system-front`의 댓글 UI(`PostCommentSection`, `CommentApiRepository`, `docs/spec/04-api-contract.md`)를 대조한 결과, 프론트엔드가 아래 4가지 댓글 계약을 기대함을 확인했습니다.

1. 댓글 작성(`POST /api/v1/posts/:postId/comments`) 시 선택적 `parentId`를 받아 최상위 댓글(`depth 0`)과 1단계 답글(`depth 1`)을 구분하고, 답글에 대한 추가 답글 요청을 HTTP `400 Bad Request`(`COMMENT_DEPTH_EXCEEDED`)로 거절함
2. 댓글 목록 조회(`GET /api/v1/posts/:postId/comments`)가 최상위 댓글 기준 0-based 페이징(`totalElements` = 최상위 댓글 총 개수)으로 각 항목에 `replies: CommentResponse[]` 배열을 중첩 반환함
3. 댓글·답글·스레드 응답 모두에 `authorProfileImageUrl: string | null`을 명시적으로 포함함
4. 최상위 댓글 삭제(`DELETE /api/v1/comments/:commentId`) 시 하위 답글도 함께 영구 삭제함

## 2. 채택한 대안

- 시스템은 `comments` 테이블에 nullable `parent_id` 컬럼(`Int?`)과 2개 복합 인덱스(`idx_comments_post_parent_created_at_id`, `idx_comments_parent_created_at_id`)를 추가하며, `ADR-0010` 원칙에 따라 물리적 외래 키(`FOREIGN KEY`)는 생성하지 않아야 합니다 (**MUST**).
- 시스템은 `Comment` 도메인 엔티티에 불변 `parentId: number | null`과 순수 판별 메서드(`isRoot()`, `isReply()`, `canHaveReply()`, `belongsToPost()`)를 추가해야 합니다 (**MUST**).
- 시스템은 답글 작성 시 부모 댓글이 존재하지 않거나 요청한 `postId`와 다른 게시글에 속하면 `404 COMMENT_NOT_FOUND`로 거절하고, 부모 댓글이 이미 답글(`!parent.canHaveReply()`)이면 `400 COMMENT_DEPTH_EXCEEDED`로 거절해야 합니다 (**MUST**).
- 시스템은 댓글 목록 조회 시 `CommentRepository.findRootPageByPostId()`로 현재 페이지의 최상위 댓글만 0-based 페이징 조회한 뒤, 조회된 최상위 댓글 식별자 목록으로 `CommentRepository.findRepliesByParentIds()`를 1회 일괄 호출하고, 최상위 댓글과 답글의 작성자 식별자 전체를 `MemberRepository.findAllByIds()`로 1회 일괄 조회하여 N+1 쿼리 없이 `CommentThreadResponse` 목록을 조립해야 합니다 (**MUST**).
- 시스템은 최상위 댓글 삭제 시 `CommentService.delete()`가 `TransactionManager.runInTransaction()` 안에서 `CommentRepository.deleteAllByParentId(commentId)`와 `CommentRepository.deleteById(commentId)`를 원자적으로 실행하도록 구성해야 합니다 (**MUST**).
- 시스템은 프로필 이미지 업로드 도메인이 도입되기 전까지 `CommentItemResponse`와 `CommentThreadResponse`에 `authorProfileImageUrl: null`을 명시적으로 직렬화해야 합니다 (**MUST**).
- 시스템은 기존 타인 댓글 수정·삭제 거절 오류 코드 `COMMENT_FORBIDDEN`(`403`)을 유지해야 합니다 (**MUST**). 프론트엔드 `apiErrorMapper.ts`는 HTTP `403` 상태 코드 폴백 문구(`이 작업을 수행할 권한이 없어요.`)로 정상 안내하며, `blog-system-node`의 `POST_FORBIDDEN`·`COMMENT_FORBIDDEN` 오류 코드 일관성을 보존합니다.

## 3. 탈락한 대안

1. **평면(Flat) 댓글 목록 반환 후 프론트엔드에서 트리 재구성**
   - 탈락 사유: 페이지 경계에서 부모 댓글과 답글이 서로 다른 페이지로 분리되는 결함이 발생하며, `blog-system-front`의 `CommentApiRepository`는 이미 `CommentThreadResponseDto`(`replies` 중첩) 계약을 사용하고 있다.
2. **최상위 댓글 삭제 시 소프트 삭제 플레이스홀더(`"삭제된 댓글입니다"`) 유지**
   - 탈락 사유: `blog-system-front`의 `CommentDeleteConfirmModal`이 `"하위 대댓글도 함께 삭제됨"`과 `"삭제한 댓글은 복구할 수 없어요."`를 명시적으로 고지하며, 원본 백엔드 계약(`R-C12`, `R-C13`)도 최상위 댓글 삭제 시 하위 답글 일괄 영구 삭제를 요구한다.
3. **`comments.parent_id`에 자기 참조 물리적 외래 키(`ON DELETE CASCADE`) 추가**
   - 탈락 사유: `ADR-0010`에서 `blog-system-node` 전체 스키마를 무-FK + 애플리케이션 트랜잭션 연쇄 삭제 구조로 통일했으며, `InMemoryCommentRepository`와 `PrismaCommentRepository`의 동작을 100% 일치시켜야 한다.
4. **무제한 계층 깊이(N-depth) 트리 댓글 지원**
   - 탈락 사유: 모바일·웹 UI 가독성과 쿼리 복잡도 제한을 위해 `blog-system-front`와 원본 계약 모두 1단계 깊이(`depth 0`·`1`)만 허용한다.

## 4. 결정 근거 및 트레이드오프

- 최상위 댓글 페이징 + `IN` 절 답글 일괄 조회 + `IN` 절 작성자 닉네임 일괄 조회는 페이지 크기와 무관하게 고정 3회 조회(`root page` + `replies batch` + `members batch`)로 N+1 문제를 완전히 차단합니다.
- `parentId`가 다른 게시글에 속한 경우 `404 COMMENT_NOT_FOUND`로 거절하면 타인의 `PRIVATE` 게시글에 존재하는 댓글 식별자 추측(IDOR)을 방지할 수 있습니다.
- 트레이드오프: 특정 최상위 댓글 하나에 수천 건의 답글이 몰리는 초대규모 트래픽에서는 답글 별도 페이징이 필요할 수 있으나, 일반 블로그 서비스 규모에서는 스레드 단위 일괄 응답이 프론트엔드 계약과 UX 측면에서 최적입니다.
