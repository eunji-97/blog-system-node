export const CommonErrorCode = {
  INVALID_INPUT: 'INVALID_INPUT',
  INVALID_REQUEST_BODY: 'INVALID_REQUEST_BODY',
  DATA_CONFLICT: 'DATA_CONFLICT',
  INTERNAL_SERVER_ERROR: 'INTERNAL_SERVER_ERROR',
} as const;

export type CommonErrorCode = (typeof CommonErrorCode)[keyof typeof CommonErrorCode];

export const COMMON_ERROR_DEFAULT_MESSAGES: Readonly<Record<CommonErrorCode, string>> = {
  [CommonErrorCode.INVALID_INPUT]: '입력값이 올바르지 않습니다.',
  [CommonErrorCode.INVALID_REQUEST_BODY]: '요청 본문을 읽을 수 없습니다.',
  [CommonErrorCode.DATA_CONFLICT]: '이미 등록된 정보와 중복됩니다.',
  [CommonErrorCode.INTERNAL_SERVER_ERROR]: '서버 내부 오류가 발생했습니다.',
};
