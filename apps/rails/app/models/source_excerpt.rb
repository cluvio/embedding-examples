# A region of one of the app's own files, read at request time, so the inspector shows the code
# that runs rather than a copy of it.
class SourceExcerpt < Data.define(:file, :first_line, :code)
  # The lines between the line `start` and the next line `finish` (both stripped), dedented.
  def self.between(file, start, finish)
    lines = Rails.root.join(file).readlines(chomp: true)
    first = lines.index { it.strip == start } or raise ArgumentError, "No #{start.inspect} in #{file}"
    last = (first + 1...lines.size).find { lines[it].strip == finish } or
      raise ArgumentError, "No #{finish.inspect} after #{start.inspect} in #{file}"
    region = lines[(first + 1)...last]
    indent = region.reject(&:blank?).map { it[/\A */].size }.min.to_i
    new(file:, first_line: first + 2, code: region.map { it[indent..] || "" }.join("\n"))
  end

  # The excerpt's lines, coloured, as Ruby or JavaScript by the file's extension.
  def lines = Highlighter.lines(code, file.end_with?(".rb") ? :rb : :js)
end
