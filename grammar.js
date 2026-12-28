/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

const PREC = {
  ternary: 1,
  bitwise: 2, // | & ^ << >> >>>
  alternative: 3, // <|>
  pipe: 4, // |>
  nullish: 5, // ??
  or: 6, // ||
  and: 7, // &&
  comparison: 8, // == != < <= > >=
  additive: 9, // + - ++ <>
  multiplicative: 10,
  unary: 11, // ! - ~
  postfix: 12, // call, ., ?., [ ]
};

function braced($, rule) {
  return seq(
    "{",
    optional($._newlines),
    optional(seq(rule, repeat(seq($._newlines, rule)), optional($._newlines))),
    "}",
  );
}
function commaSep(rule) {
  return seq(rule, repeat(seq(",", rule)));
}
// empty-allowed, trailing-comma-allowed comma list
function commaList(rule) {
  return optional(seq(commaSep(rule), optional(",")));
}

function pipeSep(rule) {
  return seq(rule, repeat(seq("|", rule)));
}

module.exports = grammar({
  name: "madlib",

  extras: ($) => [/[ \t\r\f\v\n]/, $.line_comment, $.block_comment],

  externals: ($) => [$._newline, $._chain_dot],

  word: ($) => $.identifier,

  supertypes: ($) => [$._expression, $._pattern, $._type, $._declaration],

  conflicts: ($) => [
    [$.record, $.block],
    [$.type_parameters, $._type_atom],
    [$._expression, $._pattern],
    [$._expression, $.constructor_pattern],
    [$.type_constraints, $._type],
    [$.record, $.record_pattern],
    [$.list, $.list_pattern],
    [$.tuple, $.tuple_pattern],
    [$._expression, $.record],
    [$._type, $.function_type],
    [$._expression, $.qualified_constructor],
    [$._expression, $.parameters],
  ],

  rules: {
    source_file: ($) =>
      seq(
        optional($._newlines),
        optional(
          seq(
            choice($._top_level, $._joined_declarations),
            repeat(
              seq($._newlines, choice($._top_level, $._joined_declarations)),
            ),
            optional($._newlines),
          ),
        ),
      ),

    // `} interface` or `} instance` with no newline between
    _joined_declarations: ($) =>
      seq(
        choice($.interface_declaration, $.instance_declaration),
        repeat1(choice($.interface_declaration, $.instance_declaration)),
      ),

    _newlines: ($) => repeat1($._newline),
    block: ($) => braced($, $._statement),
    interface_body: ($) => braced($, $.type_annotation),
    instance_body: ($) => braced($, $.assignment),
    do_expression: ($) => seq("do", braced($, choice($.bind, $._statement))),
    where_expression: ($) => choice($.implicit_where, $.explicit_where),
    implicit_where: ($) => seq("where", braced($, $.where_arm)),
    explicit_where: ($) =>
      seq(
        "where",
        "(",
        field("subject", $._expression),
        ")",
        braced($, $.where_arm),
      ),
    // export init = extern "madlib__array__initWithCapacity"
    extern_expression: ($) => seq("extern", field("symbol", $.string)),

    // derive Comparable DateTime
    derive_declaration: ($) =>
      seq(
        "derive",
        field("interface", $.type_identifier),
        choice(
          field("argument", choice($.type_identifier, $.identifier)),
          seq("{", commaSep(field("field", $.identifier)), "}"),
        ),
      ),

    target_name: (_) => choice("js", "llvm"),

    iftarget_directive: ($) => seq("#iftarget", field("target", $.target_name)),
    elseif_directive: ($) => seq("#elseif", field("target", $.target_name)),
    endif_directive: (_) => "#endif",
    _top_level: ($) =>
      choice(
        $._declaration,
        $.iftarget_directive,
        $.elseif_directive,
        $.endif_directive,
      ),
    // test("…", () => …)  at top level, pervasive in .spec.mad
    expression_statement: ($) => $._expression,
    typeof_expression: ($) =>
      prec(PREC.unary, seq("typeof", field("argument", $._expression))),

    _declaration: ($) =>
      choice(
        $.import_declaration,
        $.type_declaration,
        $.alias_declaration,
        $.interface_declaration,
        $.instance_declaration,
        $.derive_declaration,
        $.type_annotation,
        $.assignment,
        $.export_declaration,
        $.export_type_reference,
        $.expression_statement,
      ),
    export_declaration: ($) => seq("export", $._declaration),
    export_type_reference: ($) => seq("type", field("name", $.type_identifier)),

    // ---------- imports ----------
    // import IO from "IO"
    // import { fn } from "./File"
    // import type { Maybe } from "Maybe"
    import_declaration: ($) =>
      choice($.import_module_declaration, $.import_type_declaration),
    import_module_declaration: ($) =>
      seq(
        "import",
        field("source", choice($.namespace, $.import_list)),
        "from",
        field("path", $.string),
      ),
    import_type_declaration: ($) =>
      seq(
        "import",
        "type",
        field("source", $.import_list),
        "from",
        field("path", $.string),
      ),

    namespace: ($) => choice($.type_identifier, $.identifier),

    import_list: ($) =>
      seq("{", commaList(choice($.identifier, $.type_identifier)), "}"),

    // ---------- shared pieces ----------
    type_parameters: ($) => repeat1(field("parameter", $.identifier)),

    // Constraints reuse `type_application` -- byte-identical productions, so
    // keeping a separate `constraint` rule would only cost GLR splits.
    // The `constraints` field on the parent preserves the distinction.
    type_constraints: ($) =>
      seq(
        choice(
          $.type_application,
          seq("(", commaSep($.type_application), optional(","), ")"),
        ),
        "=>",
      ),

    // ---------- ADTs ----------
    // type Color = Hex(String) | RGB(Integer, Integer, Integer)
    type_declaration: ($) =>
      seq(
        "type",
        field("name", $.type_identifier),
        optional(field("parameters", $.type_parameters)),
        "=",
        pipeSep($.constructor),
      ),
    constructor: ($) =>
      seq(
        field("name", $.type_identifier),
        optional(seq("(", commaList($._type), ")")),
      ),

    // ---------- records / aliases ----------
    // alias CoolRec = { j :: Boolean, ...Other }
    alias_declaration: ($) =>
      seq(
        "alias",
        field("name", $.type_identifier),
        optional(field("parameters", $.type_parameters)),
        "=",
        field("body", $._type),
      ),

    // Only one spread is legal -- enforce in a lint, not the grammar.
    type_spread: ($) => seq("...", choice($.identifier, $.type_identifier)),

    // ---------- interfaces ----------
    interface_declaration: ($) =>
      seq(
        "interface",
        optional(field("constraints", $.type_constraints)),
        field("name", $.type_identifier),
        optional(field("parameters", $.type_parameters)),
        field("body", $.interface_body),
      ),

    instance_declaration: ($) =>
      seq(
        "instance",
        optional(field("constraints", $.type_constraints)),
        field("name", $.type_identifier),
        repeat(field("argument", $._type_atom)),
        field("body", $.instance_body),
      ),

    // ---------- signatures ----------
    // modX :: (a -> a) -> Maybe x -> Maybe x

    type_annotation: ($) =>
      seq(
        field("name", choice($.identifier, $.type_identifier)),
        "::",
        optional(field("constraints", $.type_constraints)),
        field("type", $._type),
      ),

    _type: ($) => choice($.function_type, $.type_application, $._type_atom),
    function_type: ($) =>
      seq(
        field("from", choice($.type_application, $._type_atom)),
        optional($._newlines),
        "->",
        field("to", $._type),
      ),

    type_application: ($) =>
      prec.right(
        seq(
          field(
            "name",
            choice($.qualified_type, $.type_identifier, $.identifier),
          ),
          repeat1(field("argument", $._type_atom)),
        ),
      ),

    qualified_type: ($) =>
      seq(
        field("module", $.type_identifier),
        token.immediate("."),
        field("name", $.type_identifier),
      ),

    _type_atom: ($) =>
      choice(
        $.type_identifier,
        $.qualified_type,
        $.identifier,
        $.record_type,
        $.tuple_type,
        $.parenthesized_type,
      ),
    parenthesized_type: ($) => seq("(", $._type, ")"),

    // ---------- bindings ----------

    assignment: ($) =>
      seq(
        field(
          "name",
          choice(
            $.record_pattern,
            $.tuple_pattern,
            $.identifier,
            $.type_identifier,
          ),
        ),

        "=",
        field("value", $._expression),
      ),

    // ---------- expressions ----------
    _expression: ($) =>
      choice(
        $.abstraction,
        $.application,
        $.if_expression,
        $.ternary_expression,
        $.where_expression,
        $.do_expression,
        $.binary_expression,
        $.unary_expression,
        $.access,
        $.access_shorthand,
        $.record,
        $.list,
        $.tuple,
        $.template_string,
        $.string,
        $.char,
        $.number,
        $.boolean,
        $.identifier,
        $.type_identifier,
        $.placeholder,
        $.parenthesized_expression,
        $.extern_expression,
        $.foreign_fence,
        $.annotated_expression,
        $.dictionary,
        $.index_access,
        $.while_expression,
        $.typeof_expression,
        $.jsx_element,
      ),

    parenthesized_expression: ($) => seq("(", $._expression, ")"),
    annotated_expression: ($) =>
      seq(
        "(",
        field("expression", $._expression),

        "::",
        field("type", $._type),
        ")",
      ),

    // (a, b) => body   |   (Book(_, _, tags)) => body
    abstraction: ($) =>
      prec.right(
        seq(
          field("parameters", $.parameters),
          "=>",
          field("body", choice($.block, $._expression, $.mutation)),
        ),
      ),
    parameters: ($) =>
      seq(
        "(",
        commaList(
          choice($.identifier, $.gap, $.record_pattern, $.tuple_pattern),
        ),
        ")",
      ),

    _statement: ($) =>
      choice(
        $.assignment,
        $.mutation,
        $.return_statement,
        $.type_annotation,
        $._expression,
      ),
    return_statement: ($) => seq("return", $._expression),

    application: ($) =>
      prec(
        PREC.postfix,
        seq(
          field("function", $._expression),
          "(",
          commaList($._expression),
          ")",
        ),
      ),
    placeholder: (_) => "$", // division($, 5)

    if_expression: ($) =>
      prec.right(
        seq(
          "if",
          "(",
          field("condition", $._expression),
          ")",
          field("consequence", choice($.block, $._expression)),
          optional(
            seq("else", field("alternative", choice($.block, $._expression))),
          ),
        ),
      ),
    ternary_expression: ($) =>
      prec.right(
        PREC.ternary,
        seq(
          field("condition", $._expression),
          "?",
          field("consequence", $._expression),
          ":",
          field("alternative", $._expression),
        ),
      ),
    while_expression: ($) =>
      seq(
        "while",
        "(",
        optional($._newlines),
        field("condition", $._expression),
        optional($._newlines),
        ")",
        optional($._newlines),
        field("body", choice($.block, $._expression)),
      ),

    where_arm: ($) =>
      seq(
        field("pattern", $._pattern),
        "=>",
        field("body", choice($.block, $._expression)),
      ),

    // do { _ <- Test.assertEquals(a, b) \n return {} }
    _bind_pattern: ($) => choice($.gap, $.identifier),
    bind: ($) =>
      seq(field("name", $._bind_pattern), "<-", field("value", $._expression)),

    binary_expression: ($) =>
      choice(
        ...[
          [PREC.bitwise, ["|", "&", "^", "<<", ">>", ">>>"]],
          [PREC.alternative, ["<|>"]],
          [PREC.pipe, ["|>"]],
          [PREC.nullish, ["??"]],
          [PREC.or, ["||"]],
          [PREC.and, ["&&"]],
          [PREC.comparison, ["==", "!=", "<", "<=", ">", ">="]],
          [PREC.additive, ["+", "-", "++", "<>"]],
          [PREC.multiplicative, ["*", "/", "%"]],
        ].flatMap(([p, ops]) =>
          ops.map((op) =>
            prec.left(
              p,
              seq(
                field("left", $._expression),
                field("operator", op),
                field("right", $._expression),
              ),
            ),
          ),
        ),
      ),
    unary_expression: ($) =>
      prec(
        PREC.unary,
        seq(
          field("operator", choice("!", "-", "~")),
          field("argument", $._expression),
        ),
      ),
    index_access: ($) =>
      prec(
        PREC.postfix,
        seq(
          field("object", $._expression),
          "[",
          field("index", $._expression),
          "]",
        ),
      ),
    mutation: ($) =>
      seq(
        field(
          "name",
          choice($.identifier, $.type_identifier, $.access, $.index_access),
        ),
        ":=",
        field("value", $._expression),
      ),

    // person.name   vs.   pipe(.name, String.toLower)
    // The access dot is `token.immediate` so it cannot follow whitespace;
    // that is what keeps it distinct from the shorthand.
    dictionary: ($) => seq("{{", commaList($.dictionary_item), "}", "}"),

    dictionary_item: ($) =>
      seq(field("key", $._expression), ":", field("value", $._expression)),
    access: ($) =>
      prec(
        PREC.postfix,
        seq(
          $._expression,
          choice(token.immediate("."), alias($._chain_dot, "."), "?."),

          field("field", choice($.identifier, $.type_identifier)),
        ),
      ),
    access_shorthand: ($) =>
      seq(".", field("field", choice($.identifier, $.type_identifier))),

    // `{}` is covered here rather than by a separate `unit` rule -- a dedicated
    // token would win the longest-match race and break every empty record/block.

    record_type: ($) =>
      seq(
        "{",
        optional(
          choice(
            seq(
              $.type_spread,
              optional(seq(",", commaList($.type_annotation))),
            ),
            seq(commaSep($.type_annotation), optional(",")),
          ),
        ),
        "}",
      ),

    record: ($) =>
      prec.dynamic(
        -1,
        seq(
          "{",
          optional($._newlines),
          commaList(choice($.field, $.spread, $.identifier)),
          "}",
        ),
      ),

    record_pattern: ($) =>
      seq(
        "{",
        optional($._newlines),
        commaList(choice($.field_pattern, $.identifier, $.spread_pattern)),
        "}",
      ),

    field: ($) =>
      seq(
        field("name", choice($.identifier, $.type_identifier)),
        ":",
        field("value", $._expression),
      ),

    field_pattern: ($) =>
      seq(
        field("name", choice($.identifier, $.type_identifier)),
        ":",
        field("pattern", $._pattern),
      ),

    spread: ($) => seq("...", $._expression),

    tuple: ($) => seq("#[", commaList($._expression), "]"),
    tuple_type: ($) => seq("#[", commaList($._type), "]"),
    tuple_pattern: ($) => seq("#[", commaList($._pattern), "]"),

    jsx_element: ($) =>
      seq(
        "<",
        field("name", $._jsx_name),
        repeat($.jsx_attribute),
        choice(
          seq("/", ">"),
          seq(
            ">",
            repeat($._jsx_child),
            "<",
            "/",
            field("close_name", $._jsx_name),
            ">",
          ),
        ),
      ),

    _jsx_name: ($) => choice($.identifier, $.type_identifier),

    jsx_attribute: ($) =>
      choice(
        seq("{", $.spread, "}"),
        seq(
          field("name", $._jsx_name),
          optional(
            seq("=", field("value", choice($.string, $.jsx_expression))),
          ),
        ),
      ),

    jsx_expression: ($) => seq("{", choice($._expression, $.spread), "}"),

    _jsx_child: ($) => choice($.jsx_element, $.jsx_expression, $.jsx_text),

    jsx_text: (_) => token(prec(-1, /[^{<>\s]([^{<>\n]*[^{<>\s])?/)),

    // ---------- patterns ----------
    _pattern: ($) =>
      choice(
        $.gap,
        $.identifier,
        $.constructor_pattern,
        $.qualified_constructor,
        $.record_pattern,
        $.list_pattern,
        $.tuple_pattern,
        $.string,
        $.char,
        $.number,
        $.boolean,
        $.type_identifier, // singleton variants: Mon, Nothing, LT
      ),
    gap: (_) => "_",
    qualified_constructor: ($) =>
      seq(
        field("module", choice($.identifier, $.type_identifier)),
        token.immediate("."),
        field("name", $.type_identifier),
      ),

    constructor_pattern: ($) =>
      seq(
        field("name", choice($.type_identifier, $.qualified_constructor)),
        "(",
        commaList($._pattern),
        ")",
      ),

    spread_pattern: ($) => seq("...", $._pattern),
    // list: ($) => seq("[", commaList(choice($._expression, $.spread)), "]"),
    // list_pattern: ($) =>
    // seq("[", commaList(choice($._pattern, $.spread_pattern)), "]"),
    list: ($) =>
      seq("[", choice(",", commaList(choice($._expression, $.spread))), "]"),

    list_pattern: ($) =>
      seq(
        "[",
        choice(",", commaList(choice($._pattern, $.spread_pattern))),
        "]",
      ),

    // ---------- FFI ----------

    foreign_fence: (_) => token(seq("#-", /[^-]*(-[^#][^-]*)*/, "-#")),

    // ---------- lexical ----------
    identifier: (_) => /[a-z_]\w*/,
    type_identifier: (_) => /[A-Z_]\w*/,
    // number: (_) => /-?\d+(\.\d+)?([eE][+-]?\d+)?/,
    number: (_) => /\d+_b|-?\d+_s|-?\d+(\.\d+)?_f|-?\d+(\.\d+)?/,
    boolean: (_) => choice("true", "false"),
    char: (_) => /'([^'\\]|\\u\{[0-9a-fA-F]+\}|\\.)'/,

    string: (_) => /"([^"\\]|\\.)*"/,

    template_string: ($) =>
      seq(
        "`",
        repeat(choice($.template_chars, $.escape_sequence, $.interpolation)),
        "`",
      ),
    template_chars: (_) => token.immediate(prec(1, /[^`$\\]+/)),

    escape_sequence: (_) => token.immediate(/\\./),
    interpolation: ($) => seq("${", $._expression, "}"),

    line_comment: (_) => token(seq("//", /.*/)),
    block_comment: (_) => token(seq("/*", /[^*]*\*+([^/*][^*]*\*+)*/, "/")),
  },
});
