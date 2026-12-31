const validatorMsgRegex =
  /(Key: '([^'.]+)\.([^']+)'\s+)?Error:[^']*for '(?<field>[^']+)'[^']*'(?<tag>[^']+)' tag/;

const errMsgRegex = /\[(?<code>[^\]]*)\]\s*(?<message>[\s\S]*)/;

const validationMsg = {
  max: 'validation.max',
  min: 'validation.min',
  required: 'validation.required',
  numeric: 'validation.numeric',
};

const extractValidatorMessage = (msg) => {
  let match = msg.match(validatorMsgRegex);
  if (match) {
    let { field } = match.groups;
    if (field) {
      field = field.substr(0, 1).toLowerCase() + field.substr(1);
    }
    const { tag } = match.groups;
    return { field, message: validationMsg[tag] || 'validation.unknown' };
  }
  match = msg.match(errMsgRegex);
  if (match) {
    const { code, message } = match.groups;
    return { code, message };
  }
  return null;
};

export default () => {
  const get = (error) => {
    const { response, code } = error;
    if (code === 'ECONNABORTED') {
      return { status: 499, data: null };
    }
    if (typeof response === 'undefined') {
      return { status: 500, data: null };
    }
    const { request, ...errorObject } = response;
    if (errorObject.status === 422) {
      const { data } = errorObject;
      if (data) {
        const validatorMessage = extractValidatorMessage(data);
        if (validatorMessage && (validatorMessage.field || validatorMessage.code)) {
          return { status: 422, data: validatorMessage };
        }
      }
    }

    return {
      status: errorObject.status || 500,
      data: errorObject.data || null,
    };
  };

  return { get };
};
