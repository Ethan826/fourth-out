#!/bin/sh
set -eu

version_output=$(cwevent -h 2>&1)
version=$(printf '%s\n' "$version_output" |
  sed -n 's/^Chadwick expanded event descriptor, version \([^ ]*\)$/\1/p')
if [ "$version" != "0.12.0" ]; then
  printf 'Expected cwevent 0.12.0, got %s\n' "$version" >&2
  exit 1
fi

references=${CHADWICK_REFERENCES:-"$HOME/Desktop/fourth-out-checks/references"}
mkdir -p data/retrosheet data/cwevent
printf '%s\n' "$version" > data/cwevent/version.txt
unzip -o "$references/2010seve.zip" \
  -d data/retrosheet
unzip -o "$references/2023eve.zip" \
  -d data/retrosheet
for year in 2010 2011 2012 2013 2014 2015 2016 2017 2018 2019 2023; do
  for file in data/retrosheet/"$year"*.EV[AN]; do
    name=$(basename "$file")
    (cd data/retrosheet
      cwevent -n -y "$year" -f 0-96 -x 0-66 "$name" \
        > "../cwevent/$name.csv")
  done
done
bun tools/chadwick/main.ts
