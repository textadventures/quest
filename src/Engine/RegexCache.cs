using System.Text.RegularExpressions;

namespace QuestViva.Engine;

// Compiled regular expressions, keyed by cache ID (a command's name, for the parser). Each entry
// remembers the regular expression it was built from. When rebuildOnChange says so (ASL 620 and
// later), asking for an ID with a different regular expression replaces the entry; otherwise the
// first one cached under an ID is returned whatever is passed.
internal class RegexCache(Func<bool> rebuildOnChange)
{
    private readonly Dictionary<string, (string Pattern, Regex Regex)> _cache = [];

    public Regex GetRegex(string regex, string cacheID)
    {
        if (_cache.TryGetValue(cacheID, out var entry) && (entry.Pattern == regex || !rebuildOnChange()))
        {
            return entry.Regex;
        }

        var result = new Regex(regex, RegexOptions.IgnoreCase);
        _cache[cacheID] = (regex, result);
        return result;
    }
}
