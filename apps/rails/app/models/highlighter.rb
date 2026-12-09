# Colours the inspector's code excerpts, a few dozen lines of this app's own Ruby and JavaScript, by
# pattern: comments, strings, numbers, keywords, literals (symbols too) and the names of methods
# called or defined. Anything else stays plain text.
module Highlighter
  Token = Data.define(:text, :kind) do
    def initialize(text:, kind: nil) = super
  end

  Language = Data.define(:pattern, :keywords, :literals)

  # Each pattern: comment | string | symbol | number | word, and whether a call follows it.
  LANGUAGES = {
    rb: Language.new(
      pattern: /
        (?<comment>\#.*)
        | (?<string>"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')
        | (?<symbol>(?<![\w:]):[A-Za-z_]\w*[?!]?|\b[A-Za-z_]\w*[?!]?:(?![:\w]))
        | \b(?<number>\d+(?:\.\d+)?)\b
        | (?<word>@{0,2}[A-Za-z_]\w*[?!]?)(?=(?<call>\s*\()?)
      /x,
      keywords: Set.new(%w[
        alias and begin break case class def defined? do else elsif end ensure for if in module next not or
        private protected public redo rescue retry return super then undef unless until when while yield
      ]),
      literals: Set.new(%w[true false nil self])
    ),
    js: Language.new(
      pattern: /
        (?<comment>\/\/.*|\/\*[\s\S]*?\*\/)
        | (?<string>'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`)
        | (?<symbol>(?!))
        | \b(?<number>\d+(?:\.\d+)?)\b
        | (?<word>[A-Za-z_$][\w$]*)(?=(?<call>\s*\()?)
      /x,
      keywords: Set.new(%w[
        as async await break case catch class const continue default delete do else export extends finally
        for from function if import in instanceof let new of return switch throw try typeof var void while yield
      ]),
      literals: Set.new(%w[true false null undefined this])
    )
  }.freeze

  # The code's lines, each a list of tokens.
  def self.lines(code, language)
    rules = LANGUAGES.fetch(language)
    tokens = []
    last = 0
    defining = false # the word after `def` names a method
    code.scan(rules.pattern) do
      match = Regexp.last_match
      word = match[:word]
      kind =
        if match[:comment] then :comment
        elsif match[:string] then :string
        elsif match[:symbol] then :literal
        elsif match[:number] then :number
        elsif rules.keywords.include?(word) then :keyword
        elsif rules.literals.include?(word) then :literal
        elsif match[:call] || defining then :function
        end
      defining = word == "def"
      tokens << Token.new(text: code[last...match.begin(0)]) << Token.new(text: match[0], kind:)
      last = match.end(0)
    end
    tokens << Token.new(text: code[last..])

    # A comment can span lines; each line gets its own piece of it.
    tokens.each_with_object([ [] ]) do |token, lines|
      token.text.split("\n", -1).each_with_index do |text, index|
        lines << [] if index.positive?
        lines.last << token.with(text:) unless text.empty?
      end
    end
  end
end
